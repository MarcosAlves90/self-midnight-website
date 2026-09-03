# SDD ledger — plan: docs/superpowers/plans/2026-09-03-session-durations.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Duração e operações de ciclo | not started |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `advanceConditionDurations` fica compatível e avança somente condições; a composição nova se chama `advanceSessionDurations`.
- Encerramento e recuperação são funções puras explícitas, não timers nem efeitos colaterais.

## Task 2 result

- RED: `npm test -- --run src/modules/session-state/index.test.ts` falhou com `advanceSessionDurations is not a function` após o teste público importar e executar as três funções novas.
- GREEN: o mesmo teste passou com 1 teste após exportar `advanceSessionDurations`, `endSessionScene` e `recoverSessionState` em `src/modules/session-state/index.ts`.
- `npm run type`: passou após a atualização do barrel público.

## Task 2 files

- `src/modules/session-state/index.ts`
- `src/modules/session-state/index.test.ts`
- `.superpowers/sdd/2026-09-03-session-durations/progress.md`
