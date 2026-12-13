# Escala da equipe (consulta)

**Endereço:** https://equipelola.net/escala-consulta/
**Para quem:** toda a equipe (somente leitura). Mostra só nome, função, horário de cada dia e as folgas, por semana.
**Banco:** lê as coleções `equipe`, `turnos`, `excecoes`, `status` e `config` da tabela `lola_escala_nova` (a mesma da Nova Escala).
Não mostra avisos, horas, custos nem critérios.

## Regra de publicação
A equipe só vê a semana que as líderes marcaram como **pronta** na Nova Escala ("Marcar como pronta").
Admin e gerente veem também os rascunhos, com um aviso.

## Menu do portal
Chave de menu: `escala_consulta` (padrão para todos os perfis). Quem tem menu personalizado precisa ser liberado em Usuários.
