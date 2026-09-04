# Plano: persistência da fila de Efeito Secundário

## Objetivo

Fazer o `EncounterState` transportar a fila de Efeito Secundário entre
transições, mantendo compatibilidade com a API explícita já existente.

## Tarefas

- [x] Escrever testes RED para eventos de fila e migração pelo avanço de turno.
- [x] Adicionar o campo opcional e os eventos ao contrato de encontro.
- [x] Implementar validação, clonagem, enqueue, replace e consumo idempotente
      no reducer de `EncounterState`.
- [x] Fazer `advanceEncounterTurn` ler e persistir a fila no encontro, sem
      quebrar callers que ainda fornecem a opção externa.
- [x] Cobrir Dano, Aflição e Enfraquecer na execução da fila persistida.
- [x] Rodar testes focados, suíte, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian e publicar um commit convencional no
      `origin/release/general`.

## Referências

- [[_Pesquisa - Secondary Effect Schedule]]
- [[10 Backlog Priorizado - Plataforma M&M]]
- [[_Tarefas - Desenvolvimento M&M]]
