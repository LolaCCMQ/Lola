-- ════════════════════════════════════════════════════════════════════════
-- Portal Lola · Fornecedores ligados às notas (17/12/2026)
-- Projeto Supabase "Reunião de Liderança" (mvjbsdpfjhywhaonvpfl)
--
-- O que faz:
--   1. Cria a tabela lola_fornecedor_cnpj: cada CNPJ das notas aponta pra um
--      fornecedor do cadastro (um fornecedor pode ter vários CNPJs/filiais).
--   2. Cria 4 funções SÓ DE LEITURA (mesmo modelo da compras_cmv que já existe):
--      fornecedores_resumo · fornecedores_pendentes · fornecedor_itens ·
--      insumo_precos_fornecedores
--   3. Cria 1 função de escrita, fornecedor_mesclar, pra juntar cadastros
--      duplicados (ex.: "Fátima (Pães)" + "Fatima Pão da Fé").
--
-- Não apaga nem altera nada que já existe. Rodar uma vez no SQL Editor.
-- ════════════════════════════════════════════════════════════════════════

-- 1. Vínculo CNPJ → fornecedor ───────────────────────────────────────────
create table if not exists public.lola_fornecedor_cnpj (
  cnpj          text primary key,                 -- só números
  fornecedor_id uuid not null references public.lola_fornecedores(id) on delete cascade,
  emitente      text,                             -- nome como vem na nota (referência)
  criado_por    text,
  criado_em     timestamptz not null default now()
);
create index if not exists lola_fornecedor_cnpj_forn_idx on public.lola_fornecedor_cnpj(fornecedor_id);

-- RLS ligada desde o início, com acesso pela chave do portal (mesmo nível
-- de acesso das outras tabelas da Cozinha, mas explícito).
alter table public.lola_fornecedor_cnpj enable row level security;
drop policy if exists "portal le vinculos"    on public.lola_fornecedor_cnpj;
drop policy if exists "portal grava vinculos" on public.lola_fornecedor_cnpj;
create policy "portal le vinculos"    on public.lola_fornecedor_cnpj for select to anon, authenticated using (true);
create policy "portal grava vinculos" on public.lola_fornecedor_cnpj for all    to anon, authenticated using (true) with check (true);

-- CNPJ sempre só com números
create or replace function public.lola_cnpj_norm(t text) returns text
language sql immutable as $$ select nullif(regexp_replace(coalesce(t,''),'\D','','g'),'') $$;


-- 2a. Resumo por fornecedor (lista principal) ─────────────────────────────
-- p_unit null = todas as unidades. Período padrão: últimos 12 meses.
create or replace function public.fornecedores_resumo(p_unit text default null,
                                                       p_desde date default (current_date - 365),
                                                       p_ate date default current_date)
returns table(fornecedor_id uuid, n_cnpjs bigint, n_notas bigint, total numeric,
              ultima_compra date, unidades text[])
language sql stable security definer set search_path to 'public' as $$
  select v.fornecedor_id,
         count(distinct v.cnpj),
         count(distinct fn.chave),
         coalesce(sum(fn.valor_total),0),
         max(fn.data_emissao),
         array_remove(array_agg(distinct fn.unit),null)
  from lola_fornecedor_cnpj v
  left join financeiro_notas fn
         on lola_cnpj_norm(fn.cnpj) = v.cnpj
        and fn.data_emissao between p_desde and p_ate
        and (p_unit is null or fn.unit = p_unit)
        and coalesce(fn.oculta_entrada,false) = false
  group by v.fornecedor_id
  order by v.fornecedor_id
$$;

-- 2b. CNPJs das notas que ainda não estão ligados a nenhum fornecedor ─────
create or replace function public.fornecedores_pendentes(p_desde date default (current_date - 365))
returns table(cnpj text, emitente text, n_notas bigint, total numeric,
              ultima_compra date, unidades text[])
language sql stable security definer set search_path to 'public' as $$
  select lola_cnpj_norm(fn.cnpj),
         (array_agg(fn.emitente order by fn.data_emissao desc))[1],
         count(*), coalesce(sum(fn.valor_total),0), max(fn.data_emissao),
         array_remove(array_agg(distinct fn.unit),null)
  from financeiro_notas fn
  where lola_cnpj_norm(fn.cnpj) is not null
    and fn.data_emissao >= p_desde
    and coalesce(fn.oculta_entrada,false) = false
    and not exists (select 1 from lola_fornecedor_cnpj v where v.cnpj = lola_cnpj_norm(fn.cnpj))
  group by lola_cnpj_norm(fn.cnpj)
  order by sum(fn.valor_total) desc, 1
$$;

-- 2c. Todos os itens comprados de um fornecedor (base das abas
--     Produtos, Compras e Preços). Usa o mesmo de-para nota→insumo do CMV.
create or replace function public.fornecedor_itens(p_fornecedor uuid,
                                                    p_desde date default (current_date - 365),
                                                    p_ate date default current_date)
returns table(chave text, unit text, numero text, data_emissao date, valor_nota numeric,
              item_desc text, qtd numeric, unidade text, vunit numeric, vtotal numeric,
              insumo_id uuid, insumo_nome text, insumo_un text, fator numeric,
              desc_norm text, ignorar boolean)
language sql stable security definer set search_path to 'public' as $$
  select fn.chave, fn.unit, fn.numero, fn.data_emissao, fn.valor_total,
         it->>'desc',
         coalesce(nullif(it->>'qtd','')::numeric,0),
         it->>'un',
         coalesce(nullif(it->>'vunit','')::numeric,0),
         coalesce(nullif(it->>'vtotal','')::numeric,0),
         case when coalesce(m.ignorar,false) then null else ins.id end,
         case when coalesce(m.ignorar,false) then null else ins.nome end,
         case when coalesce(m.ignorar,false) then null else ins.unidade_custo end,
         coalesce(m.fator,1),
         lola_desc_norm(it->>'desc'),
         coalesce(m.ignorar,false)
  from lola_fornecedor_cnpj v
  join financeiro_notas fn on lola_cnpj_norm(fn.cnpj) = v.cnpj
  cross join lateral jsonb_array_elements(coalesce(fn.itens,'[]'::jsonb)) with ordinality as x(it, n)
  left join lola_nota_insumo_map m on m.desc_norm = lola_desc_norm(it->>'desc')
  left join lola_insumos ins on ins.id = m.insumo_id
  where v.fornecedor_id = p_fornecedor
    and fn.data_emissao between p_desde and p_ate
    and coalesce(fn.oculta_entrada,false) = false
  order by fn.data_emissao desc, fn.chave, x.n
$$;

-- 2d. Comparar fornecedores: preço de um insumo em cada fornecedor ───────
create or replace function public.insumo_precos_fornecedores(p_insumo uuid,
                                                              p_desde date default (current_date - 365))
returns table(fornecedor_id uuid, fornecedor_nome text, emitente text, n_compras bigint,
              preco_medio numeric, preco_ultimo numeric, ultima_compra date)
language sql stable security definer set search_path to 'public' as $$
  with l as (
    select v.fornecedor_id, f.nome as fornecedor_nome, fn.emitente, fn.data_emissao,
           coalesce(nullif(it->>'qtd','')::numeric,0) * coalesce(m.fator,1) as q,
           coalesce(nullif(it->>'vtotal','')::numeric,0) as v
    from financeiro_notas fn
    cross join lateral jsonb_array_elements(coalesce(fn.itens,'[]'::jsonb)) it
    join lola_nota_insumo_map m on m.desc_norm = lola_desc_norm(it->>'desc')
                               and m.insumo_id = p_insumo and coalesce(m.ignorar,false) = false
    left join lola_fornecedor_cnpj v on v.cnpj = lola_cnpj_norm(fn.cnpj)
    left join lola_fornecedores f on f.id = v.fornecedor_id
    where fn.data_emissao >= p_desde and coalesce(fn.oculta_entrada,false) = false
  )
  select fornecedor_id, max(fornecedor_nome), max(emitente), count(*),
         case when sum(q) > 0 then sum(v)/sum(q) end,
         (array_agg(case when q > 0 then v/q end order by data_emissao desc))[1],
         max(data_emissao)
  from l
  group by fornecedor_id, case when fornecedor_id is null then emitente end
  order by 5 nulls last, 2, 3
$$;

-- 3. Juntar dois cadastros do mesmo fornecedor ────────────────────────────
-- Move CNPJs, pedidos e "fornecedor padrão" dos insumos de p_de para p_para
-- e inativa p_de (não apaga).
create or replace function public.fornecedor_mesclar(p_de uuid, p_para uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_de text; v_para text;
begin
  if p_de = p_para then raise exception 'Escolha dois fornecedores diferentes'; end if;
  select nome into v_de   from lola_fornecedores where id = p_de;
  select nome into v_para from lola_fornecedores where id = p_para;
  if v_de is null or v_para is null then raise exception 'Fornecedor não encontrado'; end if;

  update lola_fornecedor_cnpj   set fornecedor_id = p_para where fornecedor_id = p_de;
  update lola_pedidos_fornecedor set fornecedor_id = p_para, fornecedor_nome = v_para
   where fornecedor_id = p_de or fornecedor_nome = v_de;
  update lola_insumos set fornecedor_padrao = v_para where fornecedor_padrao = v_de;
  update lola_fornecedores set
         categorias = (select array(select distinct unnest(coalesce(a.categorias,'{}') || coalesce(b.categorias,'{}')))
                         from lola_fornecedores a, lola_fornecedores b where a.id = p_para and b.id = p_de),
         whatsapp   = coalesce(whatsapp, (select whatsapp from lola_fornecedores where id = p_de)),
         email      = coalesce(email,    (select email    from lola_fornecedores where id = p_de))
   where id = p_para;
  update lola_fornecedores set ativo = false,
         observacoes = trim(coalesce(observacoes,'') || ' [mesclado em ' || v_para || ' em ' || to_char(now(),'DD/MM/YYYY') || ']')
   where id = p_de;
end $$;

grant execute on function public.fornecedores_resumo(text,date,date)          to anon, authenticated;
grant execute on function public.fornecedores_pendentes(date)                 to anon, authenticated;
grant execute on function public.fornecedor_itens(uuid,date,date)             to anon, authenticated;
grant execute on function public.insumo_precos_fornecedores(uuid,date)        to anon, authenticated;
grant execute on function public.fornecedor_mesclar(uuid,uuid)                to anon, authenticated;
grant execute on function public.lola_cnpj_norm(text)                         to anon, authenticated;
