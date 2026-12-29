-- Central pelo preço de venda (regra da Mahara). Aplicado em 29/12/2026.
-- Antes: cópia dos itens de dezembro em public.lola_pedidos_itens_bkp_20261228 (RLS ligada, sem acesso anon/authenticated).

-- 1) Exceção: este item é vendido pelo custo
update public.lola_preproducoes set margem_venda=100, valor_venda_central=custo_por_unidade
 where nome='PP Camarão Rosa Grande UN' and ativo;

-- 2) Sugestão de pedido passa a dividir o custo pela margem da ficha
do $x$
declare f text := pg_get_functiondef('public.lola_sugestao_pedido(text)'::regprocedure);
  a text := 'THEN pp.porcao_qtd/1000.0 ELSE 1 END) AS custo_por_unidade';
  b text := 'THEN pp.porcao_qtd/1000.0 ELSE 1 END / (COALESCE(NULLIF(pp.margem_venda,0),70)/100.0)) AS custo_por_unidade';
begin
  if position(a in f)>0 then execute replace(f,a,b);
  elsif position(b in f)=0 then raise exception 'função mudou, conferir à mão'; end if;
end $x$;

-- 3) Itens de dezembro que estavam pelo custo foram trocados uma única vez (pedido 156 de fora). Não rodar de novo.
-- Voltar atrás: update public.lola_pedidos_itens i set preco_unitario=b.preco_unitario
--   from public.lola_pedidos_itens_bkp_20261228 b where b.id=i.id; e o valor_total de cada pedido a partir da mesma cópia.
