# Painel do Lola (CCMQ)
- `equipelola.net/painel/`. Duas portas:
  - login do `/adm` (Supabase Auth): função `painel_lola`, nível em `lola_painel_acesso` (`socia` ou `lider`);
  - login do portal (nome e senha, sessão `lola_session`): função `painel_lola_portal`, pessoas em `lola_painel_portal`.
    Por esta porta sai SEMPRE a versão dos líderes.
- Líder vê % da meta, ticket médio em R$ e número de pessoas (Mahara, 28/12). NÃO vê venda, meta, projeção nem compras em R$.
  Não buscar valores por outro caminho na página.
- Incluir líder: `insert into lola_painel_portal(user_id,nome) select id,name from portal_users where name='Fulano';`
- Venda, evento e pessoas vêm da planilha METAS (`metas_dias:AAAA-MM`, script `_comum/scripts/metas_sync.py`, colunas A a L).
  Sem executado lá, vale o Bitbar. Ticket = venda sem o evento / Pax. O Pax do Bitbar NÃO é usado (fica bem abaixo).
- Evento já somado no Executado (ex.: 03/12) não é somado de novo; lançado só na coluna de evento (ex.: 21/12), é somado.
- Custo da mercadoria: notas de fornecedor + Pedidos à Central prontos ou recebidos.
- Falta: ranking por atendente e vendas por hora (relatório do Bitbar), custo da equipe, reservas, MAC e Central.
- 29/12/2026: atalho no portal (menu e Acesso rápido, `painelAcesso()` no `index.html`). Aparece para admin e para quem está em `lola_painel_portal`; incluir a pessoa na tabela já libera o atalho.
