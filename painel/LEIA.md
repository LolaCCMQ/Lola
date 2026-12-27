# Painel do Lola (CCMQ)
- `equipelola.net/painel/`, com o login do `/adm` (Supabase Auth).
- Os dados vêm de UMA função, `painel_lola` (`painel/sql/`). Ela olha o e-mail do login na tabela `lola_painel_acesso`:
  `socia` recebe R$, `lider` recebe só % e quantidades. Não buscar valores por outro caminho na página.
- Incluir alguém: conta em Authentication, linha em `lola_perfis` (papel) e linha em `lola_painel_acesso` (nivel).
- Venda do dia: executado da planilha METAS; onde ela ainda não tem, Bitbar. Diferença grande aparece para as sócias.
- Custo da mercadoria: notas de fornecedor (igual a Compras/CMV) + pedidos à Central, que aquela tela não soma.
- Falta: ranking por atendente e vendas por hora (relatório do Bitbar), custo da equipe, reservas, MAC e Central.
