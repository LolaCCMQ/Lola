-- ════════════════════════════════════════════════════════════════════════
-- Portal Lola · Insumo ↔ Fornecedor nos dois sentidos (17/12/2026)
-- Rodar DEPOIS do 01-fornecedores-cnpj.sql. Só cria funções de LEITURA;
-- não altera tabela nenhuma.
--
--   insumo_compras       → toda compra de um insumo, com o fornecedor de cada uma
--                          (alimenta a ficha do insumo: histórico de compras e preços)
--   produtos_sem_insumo  → descrições de nota que ainda não foram ligadas a um insumo
--                          (sinalização "sem insumo" na aba Fornecedores)
--
-- A REGRA continua a do portal: cada descrição de nota (do jeito que o fornecedor
-- escreve) é ligada UMA vez a um insumo + fator de conversão, na tabela
-- lola_nota_insumo_map (a mesma da Entrada de Notas, do Compras/CMV e da Central).
-- Depois disso toda nota nova com a mesma descrição é reconhecida sozinha.
-- ════════════════════════════════════════════════════════════════════════

create or replace function public.insumo_compras(p_insumo uuid,
                                                  p_desde date default (current_date - 365))
returns table(chave text, unit text, numero text, data_emissao date,
              emitente text, cnpj text, fornecedor_id uuid, fornecedor_nome text,
              item_desc text, qtd numeric, unidade text, fator numeric,
              qtd_conv numeric, vtotal numeric, preco_un numeric)
language sql stable security definer set search_path to 'public' as $$
  select fn.chave, fn.unit, fn.numero, fn.data_emissao,
         fn.emitente, lola_cnpj_norm(fn.cnpj), v.fornecedor_id, f.nome,
         it->>'desc',
         coalesce(nullif(it->>'qtd','')::numeric,0),
         it->>'un',
         coalesce(m.fator,1),
         coalesce(nullif(it->>'qtd','')::numeric,0) * coalesce(m.fator,1),
         coalesce(nullif(it->>'vtotal','')::numeric,0),
         case when coalesce(nullif(it->>'qtd','')::numeric,0) * coalesce(m.fator,1) > 0
              then coalesce(nullif(it->>'vtotal','')::numeric,0)
                   / (coalesce(nullif(it->>'qtd','')::numeric,0) * coalesce(m.fator,1)) end
  from financeiro_notas fn
  cross join lateral jsonb_array_elements(coalesce(fn.itens,'[]'::jsonb)) with ordinality as x(it, n)
  join lola_nota_insumo_map m on m.desc_norm = lola_desc_norm(it->>'desc')
                             and m.insumo_id = p_insumo and coalesce(m.ignorar,false) = false
  left join lola_fornecedor_cnpj v on v.cnpj = lola_cnpj_norm(fn.cnpj)
  left join lola_fornecedores f on f.id = v.fornecedor_id
  where fn.data_emissao >= p_desde and coalesce(fn.oculta_entrada,false) = false
  order by fn.data_emissao desc, fn.chave, x.n
$$;

create or replace function public.produtos_sem_insumo(p_desde date default (current_date - 365),
                                                       p_unit text default null)
returns table(desc_norm text, item_desc text, cnpj text, emitente text,
              fornecedor_id uuid, fornecedor_nome text, unidade text,
              n_compras bigint, total numeric, ultima_compra date, unidades text[])
language sql stable security definer set search_path to 'public' as $$
  select lola_desc_norm(it->>'desc'),
         (array_agg(it->>'desc' order by fn.data_emissao desc))[1],
         lola_cnpj_norm(fn.cnpj),
         (array_agg(fn.emitente order by fn.data_emissao desc))[1],
         max(v.fornecedor_id::text)::uuid, max(f.nome),
         (array_agg(it->>'un' order by fn.data_emissao desc))[1],
         count(*),
         coalesce(sum(coalesce(nullif(it->>'vtotal','')::numeric,0)),0),
         max(fn.data_emissao),
         array_remove(array_agg(distinct fn.unit),null)
  from financeiro_notas fn
  cross join lateral jsonb_array_elements(coalesce(fn.itens,'[]'::jsonb)) it
  left join lola_nota_insumo_map m on m.desc_norm = lola_desc_norm(it->>'desc')
  left join lola_fornecedor_cnpj v on v.cnpj = lola_cnpj_norm(fn.cnpj)
  left join lola_fornecedores f on f.id = v.fornecedor_id
  where fn.data_emissao >= p_desde
    and coalesce(fn.oculta_entrada,false) = false
    and (p_unit is null or fn.unit = p_unit)
    and coalesce(it->>'desc','') <> ''
    and (m.desc_norm is null or (m.insumo_id is null and coalesce(m.ignorar,false) = false))
  group by lola_desc_norm(it->>'desc'), lola_cnpj_norm(fn.cnpj)
  order by sum(coalesce(nullif(it->>'vtotal','')::numeric,0)) desc, 1, 3
$$;

grant execute on function public.insumo_compras(uuid,date)       to anon, authenticated;
grant execute on function public.produtos_sem_insumo(date,text)  to anon, authenticated;
