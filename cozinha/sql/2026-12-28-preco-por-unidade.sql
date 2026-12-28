-- 28/12/2026 (Mahara) · item pedido por UNIDADE cuja ficha rende em g/ml: a sugestão usava o custo do QUILO.
-- Caso: "PP Milanesa de Alcatra Un" (ficha "PP Bife de Alcatra Empanado", 220 g por unidade): R$ 56,25 -> R$ 12,38.
-- Troca só a expressão do custo dentro de lola_sugestao_pedido; o resto da função fica igual.
do $x$
declare f text := pg_get_functiondef('public.lola_sugestao_pedido(text)'::regprocedure);
  a text := 'COALESCE(NULLIF(i.custo_por_unidade,0), pp.custo_por_unidade) AS custo_por_unidade';
  b text := 'COALESCE(NULLIF(i.custo_por_unidade,0), pp.custo_por_unidade * CASE WHEN i.unidade_compra=''un'' AND pp.rendimento_un IN (''g'',''ml'') AND pp.porcao_qtd>0 AND coalesce(pp.porcao_un,pp.rendimento_un)=pp.rendimento_un THEN pp.porcao_qtd/1000.0 ELSE 1 END) AS custo_por_unidade';
begin
  if position(a in f)>0 then execute replace(f,a,b);
  elsif position(b in f)=0 then raise exception 'função mudou, conferir à mão'; end if;
end $x$;
-- pedidos em aberto ao CCMQ com o preço do quilo (o 156 fica de fora: a Mahara vai verificar)
update public.lola_pedidos_itens i set preco_unitario=12.3752 from public.lola_pedidos p
 where p.id=i.pedido_id and p.unidade='ccmq' and p.numero_pedido in (159,160,161) and i.nome_item='PP Milanesa de Alcatra Un' and i.preco_unitario=56.2508;
update public.lola_pedidos p set valor_total=(select sum(i.subtotal) from public.lola_pedidos_itens i where i.pedido_id=p.id)
 where p.unidade='ccmq' and p.numero_pedido in (159,160,161);
