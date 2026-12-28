# Reuniões e Tarefas

**Endereço:** https://equipelola.net/reunioes/
**Arquivo:** `reunioes/index.html` (115 KB)
**Abre pelo portal:** menu → Reuniões & Tarefas (iframe `/reunioes/`)

## Parâmetros que ele aceita na URL
| Parâmetro | O que faz | Quem usa |
|---|---|---|
| `?view=minhas` | abre já filtrado nas tarefas da pessoa | atalho do portal |
| `?open=<id>` | abre direto num registro | portal (sino) e **app da Central** |
| `?novo=1` | abre no formulário de novo registro | atalho do portal |

⚠️ **O app da Central linka pra cá** (`/reunioes/?open=<id>` e `/reunioes/`). Se mudar o
endereço de novo, tem que mexer no `central/index.html` também.

## Cuidado ao mexer nos campos
O `central/index.html` **grava os mesmos campos** deste app (`concluido`, `concluido_em`,
`etapa`) e desenha o card com as mesmas cores e rótulos, de propósito — pro card parecer
o mesmo card nos dois lugares. Mudar nome ou significado de campo aqui **quebra a Central**.

## Frase pra abrir conversa
> "Leia `retomar/REGRAS-GERAIS.md` e `reunioes/LEIA.md`. Hoje quero mexer no Reuniões e Tarefas."

## O que não pode mexer
- `/registros.html` na raiz é **redirect** do endereço antigo — preserva `?query` e `#hash`,
  que aqui importa muito (é como o sino e a Central abrem um registro específico).
  Não apagar e não virar cópia do app.
- Nada de caminho relativo pra fora. Caminho absoluto da raiz: `/_comum/...`, `/central/`.
- O app é **autossuficiente**: não carrega nenhuma imagem, css ou js local.
- ⚠️ Este app é uma das exceções da regra dos 980px (junto com Atendimento e Eventos) —
  ver `REGRAS-GERAIS.md`, seção de padrão visual.

## Onde paramos
- 18/08/2026 — movido de `/registros.html` para `/reunioes/index.html`. Nada mudou por
  dentro. Atualizados: 4 pontos no `index.html` e 2 no `central/index.html`.
- 27/12/2026 — **Planejamento** (TESTE, `reunioes/index-teste.html` + `reunioes/planejamento.js`): telas Eventos, Agenda,
  Pautas e Apoiadores. A aba "Reunião de Líderes" sai do menu; o código e a tabela `lola_reuniao_lideres` continuam.
  - Banco: `reunioes/sql/2026-12-27-planejamento.sql` (4 tabelas novas, nada existente muda). Sem ele a tela abre e avisa.
  - Eventos é só leitura, sem contato do cliente e sem valores. Quem edita é o `/eventos/`.
  - **Assuntos** (`reunioes/assuntos.js`): um assunto = um registro de `lola_assuntos`, com um responsável principal (`dono`),
    os envolvidos (`responsaveis`) e etapas por setor (`lola_assunto_etapas`). Os setores são os do `CATS`, menos Reunião.
    Tarefa antiga, sem etapas, continua valendo e aparece na fila de todos os responsáveis.
  - **Reunião guiada**: confere combinados, trata pautas e gera a ata. O rascunho fica em `lola_reunioes`.
  - Google Agenda: `supabase/functions/agenda-lola/index.ts` (instruções no topo). Sem ela, a tela segue funcionando.
  - Não gravar valores do contrato de apoiador nessas tabelas: a chave pública do portal lê tudo.
- 28/12/2026 — **Teste da versão nova com a equipe** (pedido da Mahara): `reunioes/versao.js` nas duas páginas. Na atual aparece
  "Experimentar"; na nova, o guia "Como funciona", "Deixar sugestão" (vira pauta) e "Voltar para a atual". A escolha fica no aparelho.
  `/reunioes/?open=`, `?view=` e `?novo=` seguem valendo nas duas. Ao aprovar: `index-teste.html` vira `index.html` e `versao.js` sai.
