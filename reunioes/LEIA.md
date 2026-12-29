# Reuniões e Tarefas

**Endereço:** https://equipelola.net/reunioes/
**Arquivos:** `reunioes/index.html`, `planejamento.js` (reuniões, agenda, eventos, apoiadores), `assuntos.js` (atas e fichas), `guia.js` (botão "Como funciona")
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
- Ao mudar um dos três `.js`, trocar o `?v=` deles no `index.html`, senão o aparelho usa a cópia antiga.
- `?v=` e `?t=` são só contra cópia antiga: o app os ignora e abre nas Fichas.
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
- 28/12/2026 — **Versão nova virou a oficial** (pedido da Mahara). `index-teste.html` é só redirect. `versao.js` saiu; o guia ficou em `guia.js`.
  Para voltar atrás: `git checkout d4f4dc1 -- reunioes/index.html reunioes/versao.js` (a versão anterior lê os mesmos dados).

## Ata e ficha (28/12/2026)

- **Ata** = a reunião inteira (`lola_reunioes`, `conteudo.itens`, um item por assunto, na ordem em que foi tratado).
- **Ficha** = um assunto (`lola_assuntos`), com do que se trata, o que foi decidido, o que fazer (`lola_assunto_etapas`), responsável e linha do tempo. `origem_url` leva de volta à ata.
- Ao encerrar, cada assunto novo cria uma ficha; assunto que já tinha ficha só é atualizado; "Falar na próxima" volta para a pauta.
- A reunião seguinte do mesmo tipo começa pelas fichas ainda abertas.
- Reunião aberta no formato antigo é convertida ao abrir (`norma`). Texto antigo com vários assuntos: botão "Separar em fichas"; o texto original fica guardado.
- O texto da ata não leva `@Nome`, porque o caminho antigo criaria tarefas repetidas.
- `@` nos campos da ata, ficha, comentário e pauta abre a equipe (`portal_equipe`). Quem é marcado entra em `responsaveis` (participam) e vê a ficha em "Você participa", na fila. Título guarda só o texto, sem @.
- Dois aparelhos na mesma ata: `salva` só grava se `updated_at` for o que foi lido; senão `junta` une por assunto (vale a última edição de cada assunto).
- O primeiro `@` do assunto ou do texto vira o responsável (`dono`) se ninguém foi escolhido; os demais participam. Escolha feita à mão nunca é trocada.
- **Urgente**: `lola_assuntos.destaque` (marcado na ficha, na ata ou no formulário) ou prazo vencido, de hoje ou de amanhã. Aparece em bloco vermelho no topo da fila, do setor e de Todos, e em número na aba Fichas.
- Registro com a tag `socias` não aparece em Fichas nem nas reuniões.
