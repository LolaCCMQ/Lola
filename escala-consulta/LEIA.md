# Escala da equipe (consulta)

**Endereço:** https://equipelola.net/escala-consulta/
**Para quem:** toda a equipe (somente leitura). Mostra só nome, função, horário de cada dia e as folgas, por semana.
**Banco:** lê as coleções `equipe`, `turnos`, `excecoes`, `status` e `config` da tabela `lola_escala_nova` (a mesma da Nova Escala).
Não mostra avisos, horas, custos nem critérios.

## Página pública (sem login)
Qualquer pessoa com o endereço abre, sem entrar no portal. A página só baixa e mostra semanas marcadas como **pronta** na Nova Escala ("Marcar como pronta"). Semana em rascunho não é carregada, nem para admin: as líderes veem rascunhos na Nova Escala.
Ao abrir, vai direto para a próxima semana pronta (ou a mais recente).
Não está no menu do portal; o endereço pode ser fixado, compartilhado ou virar QR code no quadro.
