-- =====================================================================
-- TRANSFERÊNCIAS DE ESTOQUE (físico + financeiro) entre Central, Lola CCMQ e Lola MAC
-- 04/12/2026 · rodar UMA vez no SQL Editor do projeto "Reunião de Liderança"
-- (mvjbsdpfjhywhaonvpfl). Pode rodar de novo sem estragar nada (tudo é "if not exists").
--
-- O que faz:
--  1) cria lola_transferencias (cabeçalho) e lola_transferencias_itens
--  2) libera os valores novos nos estoques que têm trava (CHECK):
--       origem_tipo 'transferencia' / 'transf_entrada' nos movimentos do CCMQ e da Central
--       categoria 'mobiliario' no Inventário
--  3) funções que mexem no estoque de verdade, tudo-ou-nada (se der erro em 1 item,
--     nada é gravado):  transf_enviar · transf_receber · transf_cancelar
--  4) view lola_transferencias_fin (quanto cada unidade mandou e recebeu por mês)
--  5) no recebimento lança no Financeiro (financeiro_lancamentos), igual ao envio da Central
--     já faz: origem -valor / destino +valor, categoria transfer__entre_contas, fitid 'transf:<id>'
--
-- Onde cada estoque é mexido (o mesmo padrão que o portal já usa):
--   Central  → lola_central_estoque_mov (qtd negativa sai, positiva entra; tipo baixa/entrada)
--              item que é produção da Central (insumo com preproducao_id) → lola_central_saldo
--   Lola CCMQ→ lola_ccmq_estoque_mov  saída: tipo 'baixa' origem 'transferencia' (o saldo do
--              Lola já desconta essa origem) · entrada: tipo 'entrada' origem 'transf_entrada'
--   Lola MAC → lola_mac_estoque_mov (origem 'transferencia', qtd com sinal)
--   Inventário (louça, utensílio, equipamento, mobiliário) → lola_inv_itens + lola_inv_mov
-- =====================================================================

-- 0) DIAGNÓSTICO (só leitura) — se algo der erro, rode isto e mande o resultado
-- select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint
--  where contype='c' and conrelid in ('public.lola_ccmq_estoque_mov'::regclass,
--  'public.lola_central_estoque_mov'::regclass,'public.lola_mac_estoque_mov'::regclass,
--  'public.lola_inv_itens'::regclass,'public.lola_inv_mov'::regclass);

-- 1) TABELAS ------------------------------------------------------------
create table if not exists public.lola_transferencias (
  id            uuid primary key default gen_random_uuid(),
  numero        bigserial,
  data          date not null default (now() at time zone 'America/Sao_Paulo')::date,
  origem        text not null check (origem in ('central','ccmq','mac')),
  destino       text not null check (destino in ('central','ccmq','mac','evento')),
  motivo        text not null default 'reposicao',   -- reposicao | evento | emprestimo | devolucao | ajuste | outro
  evento_id     uuid,                                -- lola_eventos.id quando é pra/de um evento
  evento_nome   text,
  fluxo         text not null default 'confirmar' check (fluxo in ('direto','confirmar')),
  status        text not null default 'rascunho' check (status in ('rascunho','enviado','recebido','cancelado')),
  valor_total   numeric(14,2) not null default 0,    -- valor financeiro (o que o destino "paga")
  custo_total   numeric(14,2) not null default 0,    -- custo do que saiu da origem
  obs           text,
  criado_por    text,
  created_at    timestamptz not null default now(),
  enviado_por   text,  enviado_em  timestamptz,
  recebido_por  text,  recebido_em timestamptz,
  cancelado_por text,  cancelado_em timestamptz,
  constraint lola_transf_dif check (origem <> destino)
);
create index if not exists lola_transf_evento_idx on public.lola_transferencias (evento_id);
create index if not exists lola_transf_status_idx on public.lola_transferencias (status, data desc);

create table if not exists public.lola_transferencias_itens (
  id             uuid primary key default gen_random_uuid(),
  transf_id      uuid not null references public.lola_transferencias(id) on delete cascade,
  ordem          int default 0,
  tipo           text not null check (tipo in ('insumo','inventario','avulso')),
  categoria      text,              -- bebida | alimento | insumo | louca | utensilio | equipamento | mobiliario | outro
  insumo_id      uuid,              -- lola_insumos.id
  inv_item_id    text,              -- lola_inv_itens.id (texto pra não depender do tipo da coluna)
  nome           text not null,
  unidade        text,
  qtd_enviada    numeric(14,4) not null check (qtd_enviada > 0),
  qtd_recebida   numeric(14,4),
  custo_unit     numeric(14,4),     -- custo na origem
  valor_unit     numeric(14,4),     -- valor da transferência (preço Central ou custo)
  valor_total    numeric(14,2),
  evento_ref     text,              -- de qual linha do evento veio (menu/materiais), pra marcar como associado
  obs            text,
  -- elos com o que foi gravado nos estoques (pra conseguir desfazer)
  mov_saida      text,
  mov_entrada    text,
  inv_origem_id  text,
  inv_dest_id    text,
  inv_modo       text               -- 'mover' (equipamento individual) | 'qtd'
);
create index if not exists lola_transf_itens_t_idx on public.lola_transferencias_itens (transf_id);

alter table public.lola_transferencias       enable row level security;
alter table public.lola_transferencias_itens enable row level security;
drop policy if exists "portal transf" on public.lola_transferencias;
create policy "portal transf" on public.lola_transferencias for all to anon, authenticated using (true) with check (true);
drop policy if exists "portal transf itens" on public.lola_transferencias_itens;
create policy "portal transf itens" on public.lola_transferencias_itens for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.lola_transferencias, public.lola_transferencias_itens to anon, authenticated;
grant usage, select on sequence public.lola_transferencias_numero_seq to anon, authenticated;

-- 2) TRAVAS (CHECK) — acrescenta os valores novos sem apagar os antigos ----------
do $$
declare r record; vals text[]; extra text[]; col text;
begin
  for r in
    select c.conname, c.conrelid::regclass::text as tbl, pg_get_constraintdef(c.oid) as def
      from pg_constraint c
     where c.contype='c'
       and c.conrelid in ('public.lola_ccmq_estoque_mov'::regclass,'public.lola_central_estoque_mov'::regclass,'public.lola_inv_itens'::regclass)
  loop
    if r.tbl like '%lola_inv_itens' then col:='categoria'; extra:=array['mobiliario'];
    else col:='origem_tipo'; extra:=array['transferencia','transf_entrada']; end if;
    -- só mexe em trava simples do tipo "coluna IN (lista)"
    if r.def !~* ('^CHECK \(\(?\(?' || col || '\)?(::text)? = ANY') then continue; end if;
    -- já aceita os valores novos? então não mexe
    if not exists (select 1 from unnest(extra) e where r.def !~ ('\m' || e || '\M')) then continue; end if;
    -- valores atuais: aceita tanto ARRAY['a'::text,...] quanto '{a,b}'::text[]
    select array_agg(distinct v) into vals from (
      select m[1] as v from regexp_matches(r.def, '''([^''{},]+)''', 'g') as m
      union
      select trim(both '" ' from x) from regexp_matches(r.def, '''\{([^}]*)\}''', 'g') as m2, unnest(string_to_array(m2[1], ',')) x
    ) q where v <> '';
    vals := array(select distinct x from unnest(coalesce(vals,'{}') || extra) x order by 1);
    raise notice 'Ampliando % em %: era %', r.conname, r.tbl, r.def;
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I check (%I in (%s)) not valid', r.tbl, r.conname, col,
                   (select string_agg(quote_literal(x), ',') from unnest(vals) x));
  end loop;
end $$;

-- 3) FUNÇÕES ----------------------------------------------------------------
-- 3a) grava UM movimento num estoque de insumo. p_qtd com sinal (+ entra, - sai), na unidade
--     em que foi digitada (p_un); converte pra unidade de custo do insumo com central_conv_qtd
--     (a mesma do envio da Central). p_total = valor em R$ (null = custo do cadastro).
--     Devolve uma referência pra poder desfazer depois.
create or replace function public._transf_mov(p_unid text, p_insumo uuid, p_qtd numeric, p_un text,
  p_total numeric, p_ref text, p_obs text, p_quem text)
returns text language plpgsql security definer set search_path=public as $$
declare v_id text; ins record; v_alvo text; v_q numeric; v_ct numeric; v_cu numeric; v_sal record;
begin
  if p_unid not in ('central','ccmq','mac') then return null; end if;  -- 'evento' = consumo
  select id, nome, unidade_custo, custo_por_unidade, peso_un_g, preproducao_id into ins from lola_insumos where id = p_insumo;
  if not found then raise exception 'Insumo não encontrado no cadastro'; end if;

  -- produção da Central (bolinho, molho...) mora no saldo de produções da Central
  if p_unid = 'central' and ins.preproducao_id is not null then
    select * into v_sal from lola_central_saldo where preproducao_id = ins.preproducao_id for update;
    if found then
      v_alvo := coalesce(nullif(btrim(v_sal.unidade),''), ins.unidade_custo, p_un);
      v_q := case when lower(btrim(coalesce(p_un,''))) = lower(btrim(coalesce(v_alvo,''))) or coalesce(p_un,'')='' then abs(p_qtd)
                  else central_conv_qtd(abs(p_qtd), p_un, v_alvo, ins.peso_un_g) end;
      v_q := round(v_q, 4);
      if v_q is null then raise exception 'Não dá pra converter % % de "%" para % (saldo da Central). Cadastre o peso de 1 un.', abs(p_qtd), p_un, ins.nome, v_alvo; end if;
      update lola_central_saldo set saldo = coalesce(saldo,0) + sign(p_qtd) * v_q, updated_at = now(), atualizado_por = p_quem
       where preproducao_id = ins.preproducao_id;
      return 'saldo:' || ins.preproducao_id::text || ':' || v_q::text;
    end if;
  end if;

  v_alvo := coalesce(nullif(btrim(ins.unidade_custo),''), p_un);
  if coalesce(p_un,'') = '' or lower(btrim(p_un)) = lower(btrim(coalesce(v_alvo,''))) then v_q := abs(p_qtd);
  else v_q := central_conv_qtd(abs(p_qtd), p_un, v_alvo, ins.peso_un_g); end if;
  v_q := round(v_q, 4);
  if v_q is null then
    raise exception 'Não dá pra converter % % de "%" para % (unidade de custo). Use a unidade de custo ou cadastre o peso de 1 un.', abs(p_qtd), p_un, ins.nome, v_alvo;
  end if;
  v_ct := round(coalesce(p_total, v_q * coalesce(ins.custo_por_unidade,0)), 2);
  v_cu := case when v_q > 0 then round(v_ct / v_q, 4) end;

  if p_unid = 'central' then
    insert into lola_central_estoque_mov (insumo_id, tipo, qtd, unidade, custo_unit, custo_total, origem_tipo, origem_ref, data, obs, criado_por)
    values (p_insumo, case when p_qtd > 0 then 'entrada' else 'baixa' end, sign(p_qtd) * v_q, v_alvo, v_cu,
            sign(p_qtd) * v_ct, 'transferencia', p_ref, (now() at time zone 'America/Sao_Paulo')::date, p_obs, p_quem)
    returning id::text into v_id;
    return 'central:' || v_id;
  elsif p_unid = 'ccmq' then
    -- convenção do CCMQ: qtd sempre positiva; saída = baixa/'transferencia' (o saldo do Lola já desconta),
    -- entrada = entrada/'transf_entrada' (NÃO 'transferencia', senão o saldo desconta em dobro)
    insert into lola_ccmq_estoque_mov (insumo_id, tipo, qtd, unidade, custo_unit, custo_total, origem_tipo, origem_ref, data, criado_por)
    values (p_insumo, case when p_qtd > 0 then 'entrada' else 'baixa' end, v_q, v_alvo, v_cu, v_ct,
            case when p_qtd > 0 then 'transf_entrada' else 'transferencia' end, p_ref,
            (now() at time zone 'America/Sao_Paulo')::date, p_quem)
    returning id::text into v_id;
    return 'ccmq:' || v_id;
  else
    insert into lola_mac_estoque_mov (data, insumo_id, qtd, unidade, origem_tipo, origem_ref, custo_unit, custo_total, obs, criado_por)
    values ((now() at time zone 'America/Sao_Paulo')::date, p_insumo, sign(p_qtd) * v_q, v_alvo, 'transferencia', p_ref, v_cu,
            sign(p_qtd) * v_ct, p_obs, p_quem)
    returning id::text into v_id;
    return 'mac:' || v_id;
  end if;
end $$;

-- 3b) desfaz um movimento gravado pela função acima
-- p_sinal: +1 se o movimento desfeito foi entrada, -1 se foi saída
create or replace function public._transf_desmov(p_ref text, p_sinal numeric)
returns void language plpgsql security definer set search_path=public as $$
declare k text; v text;
begin
  if p_ref is null then return; end if;
  k := split_part(p_ref, ':', 1); v := split_part(p_ref, ':', 2);
  if k = 'central' then delete from lola_central_estoque_mov where id::text = v;
  elsif k = 'ccmq' then delete from lola_ccmq_estoque_mov where id::text = v;
  elsif k = 'mac'  then delete from lola_mac_estoque_mov where id::text = v;
  elsif k = 'saldo' then
    update lola_central_saldo set saldo = coalesce(saldo,0) - p_sinal * split_part(p_ref, ':', 3)::numeric, updated_at = now()
     where preproducao_id::text = v;
  end if;
end $$;

-- 3b2) custo (R$, positivo) do movimento gravado
create or replace function public._transf_custo(p_ref text, p_insumo uuid)
returns numeric language plpgsql security definer set search_path=public as $$
declare k text := split_part(p_ref, ':', 1); v text := split_part(p_ref, ':', 2); r numeric;
begin
  if p_ref is null then return 0; end if;
  if k = 'central' then select abs(custo_total) into r from lola_central_estoque_mov where id::text = v;
  elsif k = 'ccmq' then select abs(custo_total) into r from lola_ccmq_estoque_mov where id::text = v;
  elsif k = 'mac' then select abs(custo_total) into r from lola_mac_estoque_mov where id::text = v;
  elsif k = 'saldo' then select round(split_part(p_ref, ':', 3)::numeric * coalesce(custo_por_unidade,0), 2) into r from lola_insumos where id = p_insumo;
  end if;
  return coalesce(r, 0);
end $$;

create or replace function public._transf_inv_nome(p text) returns text language sql immutable as $$
  select case p when 'central' then 'Cozinha Central' when 'ccmq' then 'Lola CCMQ' when 'mac' then 'Lola MAC' else null end $$;
create or replace function public._transf_lbl(p text) returns text language sql immutable as $$
  select case p when 'central' then 'Central' when 'ccmq' then 'Lola CCMQ' when 'mac' then 'Lola MAC' when 'evento' then 'Evento' else p end $$;

-- 3c) ENVIAR: dá baixa na origem. Se o fluxo for "direto" (ou destino = evento), já recebe.
create or replace function public.transf_enviar(p_id uuid, p_quem text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare t lola_transferencias%rowtype; it lola_transferencias_itens%rowtype;
        inv lola_inv_itens%rowtype; v_ref text; v_obs text; v_custo numeric := 0; v_valor numeric := 0;
        v_origem_nome text;
begin
  select * into t from lola_transferencias where id = p_id for update;
  if not found then raise exception 'Transferência não encontrada'; end if;
  if t.status <> 'rascunho' then raise exception 'Esta transferência já foi enviada (status: %)', t.status; end if;
  if not exists (select 1 from lola_transferencias_itens where transf_id = p_id) then raise exception 'Transferência sem itens'; end if;
  v_ref := 'transf:' || t.numero;
  v_obs := 'Transferência #' || t.numero || ' → ' || _transf_lbl(t.destino) || coalesce(' · ' || t.evento_nome, '');
  v_origem_nome := _transf_inv_nome(t.origem);

  for it in select * from lola_transferencias_itens where transf_id = p_id order by ordem loop
    if it.tipo = 'insumo' then
      if it.insumo_id is null then raise exception 'Item "%" sem insumo do cadastro', it.nome; end if;
      -- saída pelo custo do cadastro (convertido pra unidade de custo dentro de _transf_mov)
      it.mov_saida := _transf_mov(t.origem, it.insumo_id, -it.qtd_enviada, it.unidade, null, v_ref, v_obs, p_quem);
      v_custo := v_custo + _transf_custo(it.mov_saida, it.insumo_id);

    elsif it.tipo = 'inventario' then
      if t.destino = 'evento' then raise exception 'Item do Inventário (%) precisa ir pra uma unidade, não pra "Evento"', it.nome; end if;
      select * into inv from lola_inv_itens where id::text = it.inv_item_id for update;
      if not found then raise exception 'Item do Inventário "%" não encontrado', it.nome; end if;
      if inv.unidade is distinct from v_origem_nome then
        raise exception '"%" está no Inventário de %, não de %', inv.nome, coalesce(inv.unidade,'?'), v_origem_nome;
      end if;
      it.inv_origem_id := inv.id::text;
      if it.qtd_enviada <> trunc(it.qtd_enviada) then raise exception 'Inventário só aceita quantidade inteira ("%": %)', inv.nome, it.qtd_enviada; end if;
      if inv.rastreio = 'individual' then
        it.inv_modo := 'mover';               -- equipamento: muda de unidade no recebimento
      else
        it.inv_modo := 'qtd';
        if coalesce(inv.qtd,0) < it.qtd_enviada then
          raise exception 'O Inventário de % tem só % de "%" (pediu %)', v_origem_nome, coalesce(inv.qtd,0), inv.nome, it.qtd_enviada;
        end if;
        update lola_inv_itens set qtd = qtd - it.qtd_enviada::int, updated_at = now() where id = inv.id;
      end if;
      insert into lola_inv_mov (item_id, tipo, quantidade, origem, destino, motivo, quem)
      values (inv.id, 'transferencia', it.qtd_enviada, v_origem_nome, _transf_inv_nome(t.destino), 'Saída · ' || v_obs, p_quem);
      v_custo := v_custo + round(coalesce(it.custo_unit,0) * it.qtd_enviada, 2);
    end if;
    it.valor_total := round(coalesce(it.valor_unit,0) * it.qtd_enviada, 2);
    v_valor := v_valor + it.valor_total;
    update lola_transferencias_itens set mov_saida = it.mov_saida, valor_total = it.valor_total,
           inv_origem_id = it.inv_origem_id, inv_modo = it.inv_modo where id = it.id;
  end loop;

  update lola_transferencias set status = 'enviado', enviado_por = p_quem, enviado_em = now(),
         custo_total = v_custo, valor_total = v_valor where id = p_id;

  if t.fluxo = 'direto' or t.destino = 'evento' then
    perform transf_receber(p_id, null, p_quem);
  end if;
  return jsonb_build_object('ok', true, 'numero', t.numero);
end $$;

-- 3d) RECEBER: dá entrada no destino. p_itens = [{"id":"<item>","qtd":<recebida>}] (opcional;
--     sem ele recebe tudo o que foi enviado). Diferença fica registrada como divergência.
create or replace function public.transf_receber(p_id uuid, p_itens jsonb default null, p_quem text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare t lola_transferencias%rowtype; it lola_transferencias_itens%rowtype; inv lola_inv_itens%rowtype;
        v_q numeric; v_ref text; v_obs text; v_dest_nome text; v_destid text; v_valor numeric := 0; v_dest lola_inv_itens%rowtype;
begin
  select * into t from lola_transferencias where id = p_id for update;
  if not found then raise exception 'Transferência não encontrada'; end if;
  if t.status <> 'enviado' then raise exception 'Só dá pra receber transferência enviada (status: %)', t.status; end if;
  v_ref := 'transf:' || t.numero;
  v_obs := 'Transferência #' || t.numero || ' ← ' || _transf_lbl(t.origem) || coalesce(' · ' || t.evento_nome, '');
  v_dest_nome := _transf_inv_nome(t.destino);

  for it in select * from lola_transferencias_itens where transf_id = p_id order by ordem loop
    v_q := it.qtd_enviada;
    if p_itens is not null then
      select (x->>'qtd')::numeric into v_q from jsonb_array_elements(p_itens) x where x->>'id' = it.id::text;
      v_q := coalesce(v_q, it.qtd_enviada);
    end if;
    if v_q < 0 then raise exception 'Quantidade recebida negativa em "%"', it.nome; end if;
    if it.tipo = 'inventario' and v_q <> trunc(v_q) then raise exception 'Inventário só aceita quantidade inteira ("%")', it.nome; end if;

    if it.tipo = 'insumo' and t.destino <> 'evento' and v_q > 0 then
      -- entra no destino pelo VALOR da transferência (é o custo pra quem recebe)
      it.mov_entrada := _transf_mov(t.destino, it.insumo_id, v_q, it.unidade,
                                    case when it.valor_unit is not null then it.valor_unit * v_q end, v_ref, v_obs, p_quem);

    elsif it.tipo = 'inventario' then
      select * into inv from lola_inv_itens where id::text = it.inv_origem_id for update;
      if not found then raise exception 'Item do Inventário "%" sumiu da origem', it.nome; end if;
      if it.inv_modo = 'mover' then
        if v_q > 0 then
          update lola_inv_itens set unidade = v_dest_nome, updated_at = now() where id = inv.id;
          it.inv_dest_id := inv.id::text;
        end if;
      elsif v_q > 0 then
        select * into v_dest from lola_inv_itens
         where unidade = v_dest_nome and coalesce(ativo,true) and lower(nome) = lower(inv.nome)
           and categoria is not distinct from inv.categoria and coalesce(rastreio,'quantidade') <> 'individual'
         order by id limit 1 for update;
        if found then
          update lola_inv_itens set qtd = coalesce(qtd,0) + v_q::int, updated_at = now() where id = v_dest.id;
          v_destid := v_dest.id::text;
        else
          insert into lola_inv_itens (nome, categoria, subcategoria, marca, modelo, referencia, fornecedor, cor, medida, foto_url,
                                      unidade, rastreio, qtd, estoque_minimo, ativo, criado_por)
          values (inv.nome, inv.categoria, inv.subcategoria, inv.marca, inv.modelo, inv.referencia, inv.fornecedor, inv.cor, inv.medida, inv.foto_url,
                  v_dest_nome, 'quantidade', v_q::int, 0, true, p_quem)
          returning id::text into v_destid;
        end if;
        it.inv_dest_id := v_destid;
      end if;
      if v_q > 0 then
        insert into lola_inv_mov (item_id, tipo, quantidade, origem, destino, motivo, quem)
        select id, 'transferencia', v_q, _transf_inv_nome(t.origem), v_dest_nome, 'Entrada · ' || v_obs, p_quem
          from lola_inv_itens where id::text = it.inv_dest_id;
      end if;
    end if;
    it.valor_total := round(coalesce(it.valor_unit,0) * v_q, 2);
    v_valor := v_valor + it.valor_total;
    update lola_transferencias_itens set qtd_recebida = v_q, mov_entrada = it.mov_entrada, inv_dest_id = it.inv_dest_id,
           valor_total = it.valor_total where id = it.id;
  end loop;

  update lola_transferencias set status = 'recebido', recebido_por = p_quem, recebido_em = now(), valor_total = v_valor where id = p_id;

  -- FINANCEIRO: mesmo padrão do envio da Central (envio_ccmq_receber): origem -valor, destino +valor,
  -- categoria transfer__entre_contas (fora da DRE até alguém recategorizar). Consumo em evento não lança.
  delete from financeiro_lancamentos where fitid = 'transf:' || p_id::text;
  if v_valor > 0 and t.destino in ('central','ccmq','mac') then
    insert into financeiro_lancamentos (unit, fitid, date, competencia, memo, amount, category, note, manual, conciliado)
    values (t.origem, 'transf:' || p_id::text, (now() at time zone 'America/Sao_Paulo')::date, to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM'),
            'Transferência #' || t.numero || ' p/ ' || _transf_lbl(t.destino), -v_valor, 'transfer__entre_contas', t.evento_nome, true, false),
           (t.destino, 'transf:' || p_id::text, (now() at time zone 'America/Sao_Paulo')::date, to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM'),
            'Transferência #' || t.numero || ' de ' || _transf_lbl(t.origem), v_valor, 'transfer__entre_contas', t.evento_nome, true, false);
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 3e) CANCELAR: desfaz tudo o que a transferência mexeu (entrada no destino e baixa na origem)
create or replace function public.transf_cancelar(p_id uuid, p_quem text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare t lola_transferencias%rowtype; it lola_transferencias_itens%rowtype; inv lola_inv_itens%rowtype;
        v_obs text; v_q numeric;
begin
  select * into t from lola_transferencias where id = p_id for update;
  if not found then raise exception 'Transferência não encontrada'; end if;
  if t.status = 'cancelado' then return jsonb_build_object('ok', true); end if;
  v_obs := 'Cancelada · Transferência #' || t.numero;

  for it in select * from lola_transferencias_itens where transf_id = p_id loop
    v_q := coalesce(it.qtd_recebida, 0);
    if it.tipo = 'insumo' then
      perform _transf_desmov(it.mov_entrada, 1);
      perform _transf_desmov(it.mov_saida, -1);
    elsif it.tipo = 'inventario' and it.inv_origem_id is not null then
      if it.inv_modo = 'mover' then
        update lola_inv_itens set unidade = _transf_inv_nome(t.origem), updated_at = now() where id::text = it.inv_origem_id;
      else
        if t.status = 'recebido' and it.inv_dest_id is not null and v_q > 0 then
          select * into inv from lola_inv_itens where id::text = it.inv_dest_id for update;
          if found and coalesce(inv.qtd,0) < v_q then
            raise exception 'Não dá pra cancelar: o Inventário de % já não tem os % de "%" que chegaram', _transf_inv_nome(t.destino), v_q, it.nome;
          end if;
          update lola_inv_itens set qtd = qtd - v_q::int, updated_at = now() where id::text = it.inv_dest_id;
        end if;
        update lola_inv_itens set qtd = coalesce(qtd,0) + it.qtd_enviada::int, updated_at = now() where id::text = it.inv_origem_id;
      end if;
      insert into lola_inv_mov (item_id, tipo, quantidade, origem, destino, motivo, quem)
      select id, 'transferencia', it.qtd_enviada, _transf_inv_nome(t.destino), _transf_inv_nome(t.origem), v_obs, p_quem
        from lola_inv_itens where id::text = it.inv_origem_id;
    end if;
    update lola_transferencias_itens set mov_saida = null, mov_entrada = null where id = it.id;
  end loop;

  delete from financeiro_lancamentos where fitid = 'transf:' || p_id::text;
  update lola_transferencias set status = 'cancelado', cancelado_por = p_quem, cancelado_em = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.transf_enviar(uuid, text), public.transf_receber(uuid, jsonb, text),
  public.transf_cancelar(uuid, text) to anon, authenticated;
revoke execute on function public._transf_mov(text, uuid, numeric, text, numeric, text, text, text),
  public._transf_desmov(text, numeric), public._transf_custo(text, uuid) from anon, authenticated, public;

-- 4) FINANCEIRO: por mês, quanto cada unidade mandou (crédito) e recebeu (débito) -------
create or replace view public.lola_transferencias_fin with (security_invoker = on) as
select to_char(data, 'YYYY-MM') as mes, origem, destino, count(*) as qtd_transf,
       sum(valor_total) as valor, sum(custo_total) as custo, sum(valor_total - custo_total) as margem
  from public.lola_transferencias
 where status in ('enviado','recebido')
 group by 1, 2, 3;
grant select on public.lola_transferencias_fin to anon, authenticated;
