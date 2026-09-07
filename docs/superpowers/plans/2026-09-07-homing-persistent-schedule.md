# Plano: fila persistente para Homing unitário

> Executar em TDD, mantendo o escopo somente na fila Homing unitária.

- [x] Criar `homing-attack-schedule.ts` com tipos, identidade, criação,
  validação, enqueue e consume.
- [x] Adicionar a fila e os três eventos ao `EncounterState`, incluindo clone,
  validação de participantes e reducer imutável.
- [x] Expor os tipos e helpers pelos barrels necessários.
- [x] Escrever testes focados da fila e dos eventos, começando pelos casos RED.
- [x] Integrar a fila à virada: hidratação compatível, consumo, execução e
  requeue automático.
- [x] Adicionar testes de virada e replay do journal.
- [x] Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e
  `git diff --check`.
- [x] Atualizar o Obsidian e fechar este plano com commit e publicação.

## Resultado

- Implementação: `ddef080` (`feat: persist unitary homing retries`).
- Publicação: `origin/release/general`; `origin/main` permaneceu em `3a1390c`.
- Gates: 199 arquivos/1.994 testes, typecheck, lint (4 avisos históricos),
  Prettier, build e `git diff --check` aprovados.
- Conhecimento: [[_Pesquisa - Homing Persistent Schedule]] e índices do
  Obsidian atualizados em 2026-09-07.
