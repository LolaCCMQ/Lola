# Cozinha Lola

**Endereço:** https://equipelola.net/cozinha/
**Arquivo:** `cozinha/index.html` (~599 KB)
**Abre pelo portal:** menu → Estoque & Cozinha (iframe apontando pra `/cozinha/?embed=1&page=<x>`)
**Abre pela Central:** `central/index.html` embute a mesma tela com `?embed=1&unidade=central&page=<x>`

## Frase pra abrir conversa
> "Leia `retomar/REGRAS-GERAIS.md`, `retomar/estoque-fichas.md` e `cozinha/LEIA.md`. Hoje quero mexer na Cozinha."

## O que tem dentro (por enquanto, tudo num arquivo só)
Estoque · Fichas Técnicas · Pré-produções · Compras/CMV · Pedidos à Central · Envios ·
Fornecedores · Conferência de preços · Descartes · Produção do dia.
São **abas do mesmo arquivo**. Quebrar em `cozinha/fichas/`, `cozinha/compras/` e
`cozinha/pedidos/` é Nível 3 — só quando for mexer naquela aba de qualquer jeito.

## O que não pode mexer
- **`estoque/lolaestoque.html` é REDIRECT.** Não apagar e **nunca** transformar de volta
  numa cópia do app — dois arquivos iguais é o erro nº 4 do REGRAS-GERAIS.
- **Nunca republicar em `lolaccmq.github.io/LolaEstoque/`.** Fora do `equipelola.net` o app
  fica cego pro login e volta a acreditar no `?u=` da URL. A tela fica igualzinha — ninguém percebe.
- **O portão é por domínio, não por pasta** (`location.hostname==='equipelola.net'`).
  Mudar de `/estoque/` pra `/cozinha/` não mexeu nele.
- Não apontar pra fora com caminho relativo. Se precisar de algo de fora, caminho absoluto
  da raiz: `/_comum/`, `/central/`.
- **RLS está DESLIGADA** em `lola_preproducoes`, `lola_fichas_tecnicas`, `lola_insumos` e
  `lola_preproducoes_itens`, e a chave anônima tem UPDATE e DELETE. Quem edita receita é
  cortina (`portal_cozinhas_edit`), não tranca. Não escrever em lugar nenhum que está protegido.

## Tabelas que usa
`lola_insumos` · `lola_fichas_tecnicas` · `lola_preproducoes` · `lola_preproducoes_itens` ·
`lola_central_estoque_mov` · `portal_users` (via `portal_cozinhas_edit`)

## Onde paramos
- **20/08/2026** — app movido de `estoque/lolaestoque.html` para `cozinha/index.html`.
  Cópia **byte a byte** (sha256 conferido). **Nada mudou por dentro** — o arquivo não tinha
  nenhum caminho relativo pra corrigir. Mudaram só os 3 pontos que apontavam pra ele:
  `index.html` (`openEstoque`), `central/index.html` (`_EST_URL`) e `eventos/index.html`
  (que ainda mandava pro `lolaccmq.github.io/LolaEstoque/`).
  Com isso o **Nível 2 fechou**: 9 apps com pasta própria.
- **17/12/2026** — Aba **Fornecedores** refeita e ligada às notas do Financeiro pelo **CNPJ**.
  Em TESTE: `cozinha/index-fornecedores-teste.html` (oficial `index.html` não mudou).
  Precisa do SQL `01-fornecedores-cnpj.sql` rodado no Supabase (tabela `lola_fornecedor_cnpj`
  + rpcs `fornecedores_resumo`, `fornecedores_pendentes`, `fornecedor_itens`,
  `insumo_precos_fornecedores`, `fornecedor_mesclar`). Ficha: Produtos · Compras · Preços · Pedido.
  Usa o mesmo de-para `lola_nota_insumo_map` do Compras/CMV. Compras no cartão (`compras_cartao`)
  ainda não entram. Ao aprovar: copiar o bloco FORNECEDORES do teste pro `index.html`.
- **18/12/2026** — Regra **nome na nota → insumo** visível nos dois sentidos (ainda em TESTE):
  1 produto = 1 insumo; cada descrição de nota é ligada UMA vez em `lola_nota_insumo_map`
  (insumo + fator) e depois é reconhecida sozinha em todo o portal. Aba Fornecedores sinaliza
  "⚠ sem insumo" (rpc `produtos_sem_insumo`) e liga direto ("Ligar a insumo" / "não é insumo").
  Ficha do insumo (`abrirFichaInsumo`, abre do Estoque e das Fichas Técnicas) ganhou
  "Fornecedores e preços", "Histórico de compras" e "Como aparece nas notas" (rpc `insumo_compras`).
  SQL: rodar `01-fornecedores-cnpj.sql` e depois `02-insumos-fornecedores.sql`.
  Pendente: a ficha do insumo da Central (`central/index.html`, cópia própria de abrirFichaInsumo).
- **18/12/2026** — SQLs 01 e 02 rodados no Supabase (notebook "Fornecedores — instalar"). Aba Fornecedores
  nova **publicada no oficial** `cozinha/index.html` (igual ao `index-fornecedores-teste.html`, que ficou
  como cópia de teste). Na estreia: 100 CNPJs sem fornecedor e 239 produtos sem insumo (12 meses).
- **18/12/2026** — **Compras/CMV: projeção do mês pela planilha "METAS Lola 2026"** (em TESTE:
  `cozinha/index-cmc-teste.html`; oficial `index.html` não mudou). Lê a aba do mês (colunas
  Dia · Executado · Meta): dias que já passaram = Executado; hoje e os próximos = Meta.
  Projeção = executado + meta restante; orçamento de cada categoria = % × projeção. Vale nas
  visões Mês/Dia/Período e Semanas (as semanas não dependem mais do faturamento digitado à mão).
  Config em `lola_config` chave `metas_planilha` = {url, abas:{"AAAA-MM":gid}} (já gravada com os
  gids de 2026; editável no botão Metas). A planilha precisa estar compartilhada por link (leitor)
  ou publicada na web — enquanto estiver privada aparece o aviso e vale o cálculo antigo.
  Só sócias (`_SOCIO`) leem a planilha. Aba abre no mês corrente (antes abria no mês anterior).
  Ao aprovar: copiar o bloco "PLANILHA DE METAS" + mudanças em _cmvMetaLoad/_cmvRender/
  _cmvRenderSemanas/_cmvEditMetas do teste pro `index.html`.
- **23/12/2026** — A planilha METAS continua **privada**. O Claude lê pelo Drive e grava em
  `lola_config` chave `metas_dias:AAAA-MM` = {lidoEm, dup, dias:{"AAAA-MM-DD":{exec,meta}}}
  (script `_comum/scripts/metas_sync.py` gera o SQL; roda num notebook do Supabase).
  Tarefa agendada atualiza 2x por dia (mês corrente + anterior). O teste `index-cmc-teste.html`
  lê primeiro esse `metas_dias`; ler o Google direto ficou só de reserva.
- **23/12/2026** — Projeção pela planilha METAS **publicada no oficial** `cozinha/index.html`
  (igual ao `index-cmc-teste.html`, que fica como cópia de teste). Colaboradores (não sócias)
  veem só percentuais: meta de CMC, CMC projetado, CMC até hoje, % do orçamento usado (geral e
  por categoria) e CMC real por semana — nenhum valor de faturamento, meta ou orçamento em R$.
- **27/12/2026** — **Compras/CMV com os Pedidos à Central** (teste em 27/12, **publicado no oficial em 28/12** com o ok da Mahara).
  Pedido da Mahara: o custo da mercadoria inclui a Central, que não tem nota nem pagamento. `_cmvBusca` junta
  `compras_cmv` + `lola_pedidos` do CCMQ (prontos ou recebidos) na categoria `cmv__central`. O valor é o do pedido.
- **28/12/2026** — **Preço por unidade na sugestão de pedido**: `lola_sugestao_pedido` usava o custo do quilo para item
  pedido em `un` cuja ficha rende em g/ml (milanesa: 56,25 em vez de 12,38). SQL em `cozinha/sql/2026-12-28-preco-por-unidade.sql`.
- **29/12/2026** — **Central sempre pelo PREÇO DE VENDA** (regra da Mahara): sugestão e pedido à mão usam custo / margem da ficha (70% se vazia).
  Exceção: Camarão Rosa Grande UN, com margem 100, vendido pelo custo. Pedidos do CCMQ de dezembro corrigidos, menos o 156, que a Mahara
  revisa. Cópia dos preços antigos: `lola_pedidos_itens_bkp_20261228` (fechada). SQL: `cozinha/sql/2026-12-29-central-preco-de-venda.sql`.
- **28/12/2026** — **"CMC do mês, posição atual" no topo do Compras/CMV** (visões Mês inteiro e Semanas > Mês), igual à do
  Painel do Lola: `_cmvPosicao`. A venda do dia segue a regra do painel (`_cmvVendaDia`): evento lançado só na coluna de
  evento é somado, e dia sem executado na METAS usa o Bitbar. Se mudar a regra aqui, mudar também em `painel_lola_miolo`.
