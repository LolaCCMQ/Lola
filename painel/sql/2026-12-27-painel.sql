-- Painel do Lola (27/12/2026) · só leitura do que já existe. Cria 2 tabelas de acesso e 3 funções.
-- Quem decide o que cada pessoa recebe são ESTAS funções: o faturamento nunca sai do banco para quem é líder.
-- Líder vê ticket médio em R$ e número de pessoas (decisão da Mahara, 28/12, ciente de que dá para calcular a venda).
-- Não recebe venda, meta, projeção nem compras em R$.
-- Desfazer: drop function public.painel_lola(date,boolean); drop function public.painel_lola_portal(uuid,date);
--   drop function public.painel_lola_miolo(date,boolean,boolean,text); drop table public.lola_painel_acesso, public.lola_painel_portal;
begin;
create table if not exists public.lola_painel_acesso (
  email text primary key check (email = lower(email)),
  nome text not null,
  nivel text not null check (nivel in ('socia','lider')),
  created_at timestamptz not null default now()
);
alter table public.lola_painel_acesso enable row level security;           -- sem política: ninguém lê nem altera pelo site
revoke all on public.lola_painel_acesso from public, anon, authenticated;

insert into public.lola_painel_acesso (email, nome, nivel) values
  ('mahara@lolabar.com.br','Mahara','socia'), ('bianca@lolabar.com.br','Bianca','socia'),
  ('paola@lolabar.com.br','Paola','lider'), ('charles@lolabar.com.br','Charles','lider'),
  ('bruno@lolabar.com.br','Bruno','lider'), ('will@lolabar.com.br','Will','lider'),
  ('fernanda@lolabar.com.br','Fernanda (Intelecta)','lider'), ('bruna@lolabar.com.br','Bruna (Intelecta)','lider'),
  ('tati@lolabar.com.br','Tati (Intelecta)','lider')
on conflict (email) do nothing;

/* Líderes entram com o MESMO login do portal (nome e senha): a sessão do portal traz o id da pessoa.
   Por esta porta só sai a versão dos líderes, nunca a das sócias. */
create table if not exists public.lola_painel_portal (user_id uuid primary key, nome text not null, created_at timestamptz not null default now());
alter table public.lola_painel_portal enable row level security;
revoke all on public.lola_painel_portal from public, anon, authenticated;
insert into public.lola_painel_portal (user_id,nome) select id,name from public.portal_users
 where active and name in ('Lucas','Luana','Will','Intelecta','Paola','Charles','Bruno') on conflict (user_id) do nothing;

create or replace function public.painel_lola_miolo(p_dia date, so boolean, p_alterna boolean, v_nome text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  seg date; dom date; ref date; m1 date; m2 date;
  j_dias jsonb; j_mes jsonb; j_cmc jsonb; j_canc jsonb; j_prod jsonb; j_prox jsonb; j_set jsonb; j_desc jsonb; j_div jsonb;
  at jsonb := '[]'; x record; n int; t text; d date;
  s_venda numeric; s_meta numeric; s_total numeric; s_pax numeric; s_ref numeric; s_tref numeric; s_ev numeric; pax_falta text; ult date; lido_em timestamptz;
  mv numeric; mm numeric; resto numeric; proj numeric; pend text; g_forn numeric; g_cen numeric; pct_meta numeric; hoje_pes int;
begin
  seg := date_trunc('week', least(coalesce(p_dia, hoje-1), hoje))::date; dom := seg+6;
  ref := least(greatest(hoje-1, seg), dom); m1 := date_trunc('month', ref)::date; m2 := (m1 + interval '1 month - 1 day')::date;

  /* um registro por dia, da planilha METAS (executado, meta, evento, pax); sem executado lá, vale o Bitbar.
     Evento: às vezes já está somado no Executado (03/12), às vezes não (21/12). Se o Executado sozinho é o que
     mais se parece com o Bitbar, o evento está de fora e é somado aqui. Ticket = venda do salão (sem evento) / pax. */
  with metas as (
    select e.k::date d, (e.v->>'meta')::numeric meta, nullif((e.v->>'exec')::numeric,0) ex, nullif((e.v->>'pax')::numeric,0) pax,
      coalesce((e.v->>'valor_evento')::numeric,0) ev, e.v->>'evento' evn
    from lola_config c cross join lateral jsonb_each(c.value::jsonb->'dias') e(k,v) where c.key ~ '^metas_dias:\d{4}-\d{2}$'
  ), d0 as (
    select coalesce(m.d,b.data) d, m.meta, m.ex, b.venda_produtos bit, m.pax, coalesce(m.ev,0) ev, m.evn, b.clima, b.qtde_cancelados canc,
      coalesce(m.ev,0)>0 and (coalesce(m.ex,b.venda_produtos,0)<m.ev or coalesce(abs(m.ex-m.ev-b.venda_produtos)>abs(m.ex-b.venda_produtos),false)) fora
    from metas m full join (select * from lola_bitbar_dias where unidade='CCMQ') b on b.data = m.d
  ), dd as (
    select d0.*, v.venda, v.venda-d0.ev salao from d0 cross join lateral
      (select case when d0.d<hoje then coalesce(ex,bit)+case when fora then ev else 0 end end venda) v
  ), tk as ( /* referência: mesmo dia da semana, 8 semanas anteriores */
    select a.d, sum(h.salao)/nullif(sum(h.pax),0) r, avg(h.pax) pm
    from dd a join dd h on h.d between a.d-56 and a.d-7 and extract(dow from h.d)=extract(dow from a.d) and h.pax>0 and h.salao>0
    where a.d between seg and dom or a.d = hoje group by a.d
  ), sem as (select dd.*, tk.r, tk.pm, case when dd.pax>0 and dd.salao>0 then dd.salao/dd.pax end tkt from dd left join tk on tk.d=dd.d where dd.d between seg and dom)
  select (select jsonb_agg(jsonb_build_object('d',s.d,'pct',round(100*s.venda/nullif(s.meta,0)),'ev_pct',case when s.venda is not null and s.ev>0 then round(100*s.ev/nullif(s.meta,0)) end,
              'pessoas',s.pax,'pessoas_pct',round(100*s.pax/nullif(s.pm,0)),'clima',s.clima,'canc',s.canc,'ticket',round(s.tkt,2),'tk_pct',round(100*s.tkt/nullif(s.r,0)))
            || case when so then jsonb_build_object('venda',s.venda,'meta',s.meta,'evento',case when s.ev>0 then s.ev end,'evento_nome',s.evn) else '{}' end order by s.d) from sem s),
    (select sum(venda) from sem), (select sum(meta) from sem where venda is not null and meta is not null), (select sum(ev) from sem where venda is not null),
    (select sum(salao) from sem where tkt is not null), (select sum(pax) from sem where tkt is not null), (select sum(r*pax) from sem where tkt is not null and r is not null), (select sum(salao) from sem where tkt is not null and r is not null),
    (select string_agg(to_char(sem.d,'DD/MM'),', ' order by sem.d) from sem where sem.d<hoje and venda>0 and pax is null),
    (select max(dd.d) from dd where dd.venda is not null),
    (select sum(venda) from dd where dd.d between m1 and m2), (select sum(meta) from dd where dd.d between m1 and m2),
    (select sum(meta) from dd where dd.d between m1 and m2 and venda is null),
    (select string_agg(to_char(dd.d,'DD/MM'),', ' order by dd.d) from dd where dd.d between m1 and m2 and dd.d<hoje and meta>0 and venda is null),
    (select (round(dd.meta/nullif(tk.r,0)/10)*10)::int from dd join tk on tk.d=dd.d where dd.d=hoje and dd.meta>0),
    (select jsonb_agg(jsonb_build_object('d',dd.d,'planilha',salao,'bitbar',bit) order by dd.d) from dd where dd.d between m1 and m2 and ex is not null and bit is not null and abs(salao-bit)>greatest(1000,bit*0.2))
  into j_dias,s_venda,s_meta,s_ev,s_total,s_pax,s_ref,s_tref,pax_falta,ult,mv,mm,resto,pend,hoje_pes,j_div;
  proj := coalesce(mv,0)+coalesce(resto,0);
  j_mes := jsonb_build_object('mes',m1,'proj_pct',round(100*proj/nullif(mm,0)))
    || case when so then jsonb_build_object('venda',mv,'meta',mm,'proj',proj,'sem_dado',pend,'divergencias',coalesce(j_div,'[]')) else '{}' end;

  /* custo da mercadoria: notas de fornecedor nas categorias do CMC + pedidos à Central (que não têm nota) */
  with g as (select r.plano_id, sum(r.valor) v from compras_cmv('ccmq',m1,m2) r where r.plano_id <> 'cmv__central' group by 1),
  c as (select k.categoria, k.pct, case when k.plano_id='cmv__central' then
          (select sum(p.valor_total) from lola_pedidos p where p.unidade='ccmq' and p.data_pedido between m1 and m2 and p.status not in ('cancelado','rascunho') and (p.central_status='pronto' or p.status like 'recebido%'))
          else (select g.v from g where g.plano_id=k.plano_id) end v, k.plano_id='cmv__central' cen
        from lola_cmc_categoria k where k.ativo)
  select sum(v) filter (where not cen), sum(v) filter (where cen), sum(pct),
    jsonb_agg(jsonb_build_object('nome',categoria,'pct',round(100*coalesce(v,0)/nullif(proj,0),1),'meta',round(100*pct,1),'hoje',round(100*coalesce(v,0)/nullif(mv,0),1),'uso',round(100*coalesce(v,0)/nullif(proj*pct,0)),'zerado',coalesce(v,0)=0)
        || case when so then jsonb_build_object('valor',coalesce(v,0),'saldo',proj*pct-coalesce(v,0)) else '{}' end
      order by coalesce(v,0)=0, coalesce(v,0)/nullif(proj*pct,0) desc nulls last, categoria)
  into g_forn,g_cen,pct_meta,j_cmc from c;
  j_cmc := jsonb_build_object('fornecedores',round(100*g_forn/nullif(proj,0),1),'central',round(100*g_cen/nullif(proj,0),1),
    'total',round(100*(coalesce(g_forn,0)+coalesce(g_cen,0))/nullif(proj,0),1),'ate_hoje',round(100*(coalesce(g_forn,0)+coalesce(g_cen,0))/nullif(mv,0),1),'meta',round(100*pct_meta,1),'uso',round(100*(coalesce(g_forn,0)+coalesce(g_cen,0))/nullif(proj*pct_meta,0)),'categorias',j_cmc)
    || case when so then jsonb_build_object('v_fornecedores',g_forn,'v_central',g_cen,'saldo',proj*pct_meta-coalesce(g_forn,0)-coalesce(g_cen,0)) else '{}' end;

  /* cancelamentos: o Bitbar junta motivos com ";", então a quantidade é dividida entre eles */
  with b as (select p.id,p.produto,p.qtde_cancelada q,trim(z.m) m,count(*) over (partition by p.id) k from lola_bitbar_produtos p
      cross join lateral regexp_split_to_table(coalesce(nullif(trim(p.motivo_cancel),''),'sem motivo'),';') z(m) where p.unidade='CCMQ' and p.data between seg and dom and p.qtde_cancelada>0),
  c as (select case when m ~* 'demora|desist' then 'Demora' when m ~* 'em falta|tem mais|acabou|esgot' then 'Produto em falta' when m ~* 'troc' then 'Troca pedida'
      when m ~* 'erro|duplic|^era |lan[cç]amento|entregue' then 'Erro de pedido ou lançamento' when m='sem motivo' then 'Sem motivo anotado' else 'Outros' end mot, produto, q/k q from b),
  s as (select mot,produto,sum(q) q from c group by 1,2)
  select jsonb_agg(jsonb_build_object('motivo',mot,'qtd',q,'itens',it) order by q desc) into j_canc from (select mot,round(sum(q)) q,(array_to_string((array_agg(produto order by q desc,produto))[1:3],', ')) it from s group by mot) w;

  with p as (select produto, case when grupo ~* 'prato|tapa|doce|sandu|kids|vegan' then 'comida' when grupo ~* 'adicional|lojinha' then null else 'bebida' end tp, sum(coalesce(qtde_liquida,qtde)) q, sum(valor) v
      from lola_bitbar_produtos where unidade='CCMQ' and data between seg and dom group by 1,2),
  r as (select *,row_number() over (partition by tp order by q desc) i from p where tp is not null)
  select jsonb_object_agg(tp,l) into j_prod from (select tp,jsonb_agg(jsonb_build_object('nome',produto,'qtd',round(q)) || case when so then jsonb_build_object('valor',v) else '{}' end order by q desc) l from r where i<=5 group by tp) w;

  select jsonb_agg(w.j order by w.d) into j_prox from (
    select * from (
      select e.data d, jsonb_build_object('d',e.data,'t',e.nome,'s',concat_ws(', ',case e.local when 'mac' then 'MAC' when 'central' then 'Central' when 'catering' then 'Catering' else 'CCMQ' end,nullif(e.horario,''),case when coalesce(e.pax_in+coalesce(e.pax_out,0),e.pax)>0 then coalesce(e.pax_in+coalesce(e.pax_out,0),e.pax)||' pessoas' end),'conf',e.status='aprovado','url','/eventos/?ev='||e.id) j
      from lola_eventos e where not e.arquivado and e.status not in ('cancelado','realizado') and e.data between hoje and hoje+21
      union all
      select q.data, jsonb_build_object('d',q.data,'t',case when q.tipo='reuniao' then 'Reunião '||q.titulo else q.titulo end,'s',q.hora,'conf',true,'url','/reunioes/?view=agenda') from lola_datas q where not q.arquivado and q.data between hoje and hoje+21
    ) u order by d limit 8) w;

  with e as (select s.setor, s.prazo from lola_assunto_etapas s join lola_assuntos a on a.id=s.assunto_id and not coalesce(a.concluido,false)
      where not s.feita and not s.arquivada and not exists (select 1 from lola_assunto_etapas p where p.id=s.aguarda and not p.feita)
    union all
    select coalesce(a.categorias->>0,'Sem setor'), a.prazo from lola_assuntos a where a.eh_tarefa and not coalesce(a.concluido,false) and not exists (select 1 from lola_assunto_etapas s where s.assunto_id=a.id and not s.arquivada))
  select jsonb_agg(jsonb_build_object('setor',setor,'n',c,'atrasados',l) order by l desc,c desc), coalesce(sum(l),0) into j_set,n from (select setor,count(*) c,count(*) filter (where prazo<hoje) l from e group by 1) w;
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 tarefa atrasada' else n||' tarefas atrasadas' end,'s','Em Reuniões e Tarefas','tom','r','url','/reunioes/'); end if;

  select count(*), string_agg(trim(nome),', ' order by nome) into n,t from equipamentos where status='problema' and (lojas is null or 'ccmq'=any(lojas));
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 equipamento com problema' else n||' equipamentos com problema' end,'s',t,'tom','r','url','/manutencoes/'); end if;
  select count(*), string_agg(nome,', ' order by ultima_data) into n,t from preventivas where ultima_data ~ '^\d{4}-\d{2}-\d{2}$' and 'ccmq'=any(lojas) and ultima_data::date+frequencia_dias<hoje;
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 manutenção preventiva vencida' else n||' manutenções preventivas vencidas' end,'s',t,'tom','r','url','/manutencoes/'); end if;
  for x in select p.nome,p.inicio_periodo i,p.meses_periodo q,p.prazo_relatorio_dias z,
      ((extract(year from hoje)-extract(year from p.inicio_periodo))*12+extract(month from hoje)-extract(month from p.inicio_periodo)-case when extract(day from hoje)<extract(day from p.inicio_periodo) then 1 else 0 end)::int/p.meses_periodo k,p.id from lola_apoiadores p where p.ativo loop
    if x.k>0 then d := (x.i+make_interval(months=>x.k*x.q))::date-1;
      if not exists (select 1 from lola_apoio_registros r where r.apoiador_id=x.id and r.tipo='relatorio' and not r.arquivado and r.mes=to_char(d,'YYYY-MM')) then
        at := at || jsonb_build_object('t','Relatório da '||x.nome,'s','Período até '||to_char(d,'DD/MM/YYYY')||', não marcado como enviado. Prazo: '||to_char(d+x.z,'DD/MM'),'tom',case when d+x.z<hoje then 'r' else 'm' end,'url','/reunioes/index-teste.html?view=apoio'); end if; end if;
  end loop;
  select max((c.value::jsonb->>'lidoEm')::timestamptz) into lido_em from lola_config c where c.key ~ '^metas_dias:';
  if lido_em < now()-interval '36 hours' then at := at || jsonb_build_object('t','Planilha METAS sem atualizar no portal','s','Última leitura em '||to_char(lido_em at time zone 'America/Sao_Paulo','DD/MM às HH24:MI')||'. Vendas, pessoas e CMC podem estar atrasados.','tom','r'); end if;
  select count(*) into n from lola_eventos where not arquivado and data between hoje and hoje+14 and status in ('pre','orcamento');
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 evento sem confirmação' else n||' eventos sem confirmação' end,'s','Acontecem nos próximos 14 dias','tom','m','url','/eventos/'); end if;
  select count(*) into n from lola_pedidos where unidade='ccmq' and data_pedido<hoje-2 and (status='pronto_entrega' or (status='solicitado' and central_status='pronto'));
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 pedido à Central sem recebimento' else n||' pedidos à Central sem recebimento' end,'s','Prontos na Central, falta confirmar no portal','tom','m','url','/cozinha/'); end if;
  select max(z.data) into d from lola_descartes z where z.unidade='ccmq';
  if d is null or d<hoje-7 then at := at || jsonb_build_object('t','Descartes sem registro','s','Último em '||coalesce(to_char(d,'DD/MM'),'nenhuma data'),'tom','m','url','/cozinha/'); end if;
  select count(*) into n from lola_eventos where not arquivado and data<hoje and status in ('pre','orcamento','aprovado');
  if n>0 then at := at || jsonb_build_object('t',case when n=1 then '1 evento passado em aberto' else n||' eventos passados em aberto' end,'s','Marcar como realizado ou cancelado','tom','m','url','/eventos/'); end if;

  d := date_trunc('month', (select max(z.data) from lola_descartes z where z.unidade='ccmq'))::date;
  select jsonb_build_object('mes',d,'motivos',jsonb_agg(jsonb_build_object('motivo',mot,'qtd',c) || case when so then jsonb_build_object('valor',v) else '{}' end order by c desc)) into j_desc
  from (select coalesce(nullif(z.motivo,''),'sem motivo') mot,count(*) c,coalesce(sum(z.valor),0) v from lola_descartes z where z.unidade='ccmq' and z.data>=d group by 1) w;

  return jsonb_build_object('nivel',case when so then 'socia' else 'lider' end,'pode_alternar',p_alterna,'nome',v_nome,'hoje',hoje,'seg',seg,'dom',dom,'vendas_ate',ult,
    'semana',jsonb_build_object('pct',round(100*s_venda/nullif(s_meta,0)),'ticket',round(s_total/nullif(s_pax,0),2),'pessoas',s_pax,'hoje_pessoas',hoje_pes,'pax_falta',pax_falta,'tem_evento',coalesce(s_ev,0)>0,'tk_pct',round(100*s_tref/nullif(s_ref,0)),'dias',coalesce(j_dias,'[]'))
      || case when so then jsonb_build_object('venda',s_venda,'meta',s_meta,'evento',s_ev) else '{}' end,
    'mes',j_mes,'cmc',j_cmc,'cancelamentos',coalesce(j_canc,'[]'),'produtos',coalesce(j_prod,'{}'),'proximos',coalesce(j_prox,'[]'),'setores',coalesce(j_set,'[]'),'atencao',at,'descartes',j_desc);
end $fn$;
revoke all on function public.painel_lola_miolo(date,boolean,boolean,text) from public, anon, authenticated;

create or replace function public.painel_lola(p_dia date default null, p_como_lider boolean default false)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare n text; m text;
begin
  select a.nivel, a.nome into n, m from lola_painel_acesso a where a.email = lower(auth.jwt()->>'email');
  if n is null then return jsonb_build_object('erro','sem_acesso'); end if;
  return painel_lola_miolo(p_dia, n='socia' and not coalesce(p_como_lider,false), n='socia', m);
end $fn$;

create or replace function public.painel_lola_portal(p_user uuid, p_dia date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare m text;
begin
  select u.name into m from lola_painel_portal a join portal_users u on u.id=a.user_id where a.user_id=p_user and u.active;
  if m is null then return jsonb_build_object('erro','sem_acesso'); end if;
  return painel_lola_miolo(p_dia, false, false, m);
end $fn$;
revoke all on function public.painel_lola_portal(uuid,date) from public;
grant execute on function public.painel_lola_portal(uuid,date) to anon, authenticated;
revoke all on function public.painel_lola(date,boolean) from public, anon;
grant execute on function public.painel_lola(date,boolean) to authenticated;
commit;
