# Transferências de estoque

**Endereço:** https://equipelola.net/transferencias/
**Arquivo:** `transferencias/index.html`
**Banco:** `transferencias/sql/2026-12-04-transferencias.sql` (rodar UMA vez no SQL Editor, projeto Reunião de Liderança)
**Abre pelo portal:** menu → Transferências (iframe `/transferencias/`)
**Também abre de:** Eventos → aba 🔁 Transferências (`?embed=1&evento=<id>&unidade=<local>`) ·
Inventário → botão ⇄ no topo (`?embed=1&tipo=inventario`)

## O que é
Mandar coisas de uma unidade pra outra (Cozinha Central, Lola CCMQ, Lola MAC) ou dar baixa de
consumo num evento, mexendo no **estoque físico e no financeiro** de uma vez:

| O que vai | Onde mexe |
|---|---|
| Bebidas, alimentos, insumos (`lola_insumos`) | Central `lola_central_estoque_mov` · CCMQ `lola_ccmq_estoque_mov` · MAC `lola_mac_estoque_mov` |
| Produção da Central (insumo com `preproducao_id`) saindo/entrando na Central | `lola_central_saldo` |
| Louças, utensílios, equipamentos, **mobiliário** | `lola_inv_itens` + `lola_inv_mov` |
| Item avulso | só registro |

Quem mexe no estoque são as funções do banco `transf_enviar`, `transf_receber`, `transf_cancelar`
— **tudo ou nada**: se um item falhar, nada é gravado.

## Regras combinadas (Mahara, 04/12/2026)
- **Valor:** saindo da Central = preço de venda da Central (`lola_catalogo_central`, preço CCMQ ou MAC
  conforme o destino; acha pelo nome do insumo). Entre CCMQ e MAC = custo do insumo. Sempre editável na linha.
- **Fluxo, depende da situação:** "Destino confere ao receber" (sai na hora, entra quando o destino
  confirma e pode ajustar o que chegou) ou "Já entregue" (sai e entra na hora).
- **Evento:** destino "Evento (consumo)" só dá baixa. Itens do Inventário precisam ir pra uma unidade.
- Cancelar desfaz tudo (entrada no destino e baixa na origem).

## Financeiro
No **recebimento** grava 2 linhas em `financeiro_lancamentos` (mesmo padrão do `envio_ccmq_receber`):
origem `-valor`, destino `+valor`, categoria `transfer__entre_contas`, `fitid = 'transf:<id>'`.
Cancelar apaga as duas. Consumo em evento não lança.

## Unidades
A quantidade vai na unidade digitada na linha; o banco converte pra unidade de custo do insumo com
`central_conv_qtd` (a mesma do envio da Central). Se não souber converter (ex.: un → kg sem peso
cadastrado), recusa e não grava nada. Inventário é sempre número inteiro.

## Convenções nos estoques
- CCMQ: saída = `tipo 'baixa'`, `origem_tipo 'transferencia'`, qtd positiva (o saldo do Lola já desconta).
  Entrada = `tipo 'entrada'`, `origem_tipo 'transf_entrada'` (NÃO usar 'transferencia' na entrada: o saldo
  descontaria em dobro).
- Central: qtd com sinal, `origem_tipo 'transferencia'`. MAC: qtd com sinal, `origem_tipo 'transferencia'`.
- `origem_ref` = `transf:<numero>` em todos.

## O que não mexeu
- A seção **Pedidos → Enviar / Recebimentos** do app Cozinha continua como estava.
- A lista de "Transferência de itens entre unidades" da Desprodução do Eventos continua como registro;
  ganhou um aviso apontando pra aba nova.

## Pendências
- `lola_inv_itens` não tem custo: item de Inventário vai com valor 0, a não ser que digite.
- Pedidos à Central continuam com o financeiro deles; a aba Financeiro desta tela não soma pedidos.
- As tabelas de estoque têm RLS ligada; as funções são SECURITY DEFINER (passam por cima), como o envio da Central.
