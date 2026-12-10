# Nova Escala

**Endereço:** https://equipelola.net/escala-nova/
**Arquivo:** `escala-nova/index.html` (página única, sem arquivos externos além da fonte do Google)
**Abre pelo portal:** menu → Nova Escala (iframe `/escala-nova/`)
**Banco:** Supabase — tabela `lola_escala_nova` (coleção/id/dados em JSON) + função `escala_nova_merge`
**Setup do banco:** rodar `criar-tabela.sql` (a carga inicial com nomes da equipe NÃO fica no repositório, que é público) no SQL Editor do Supabase.

## ⚠️ Não confundir
Existe a **Escala** antiga do portal (`/escala/`, bundle React fechado, tabelas `lola_escala` e
`lola_escala_pessoas`) e a **Escala da Central** (`central/escala.html`). A Nova Escala é outro app, com
tabela própria. Nenhum dos dois foi alterado.

## O que é
Grade pessoa × dia para as líderes montarem a escala (turnos Dia/Inter/Noite/Folga/Outro horário),
visão "Por hora", freelas por semana, setores (Cozinha, Bar, Salão, Limpeza, Gerência) e aba **Gestão**
com os critérios (jornada, dias seguidos, descanso entre turnos, mínimo por hora) e os avisos.
Custos e folha ficam FORA desta versão (vão para o app de retaguarda).

## Permissões (vêm do login do portal — `localStorage.lola_session`)
- `admin`: edita a escala e a aba Gestão (critérios, turnos, funcionamento).
- `gerente`: edita a escala.
- demais perfis: só leitura.
Sem sessão do portal a página mostra "Sem conexão com o banco compartilhado".

## Como funciona por dentro
Um bloco `<script>` no começo da página (`window.claude`) emula o banco da versão original em cima do
Supabase REST: lê por coleção e atualiza sozinho a cada 4 s; grava com upsert e, para células de turno,
com a função `escala_nova_merge` (várias líderes editando a mesma semana não se sobrescrevem).

## Onde paramos
- 10/12/2026 — criada, tabela criada no Supabase e menu "Nova Escala" colocado no `index.html` oficial (admin e gerente). `index-nova-escala-teste.html` fica como cópia de apoio. Para desfazer: `git revert` do commit "Portal: menu Nova Escala".
