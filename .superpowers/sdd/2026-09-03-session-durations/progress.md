# SDD ledger — plan: docs/superpowers/plans/2026-09-03-session-durations.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Duração e operações de ciclo | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `advanceConditionDurations` fica compatível e avança somente condições; a composição nova se chama `advanceSessionDurations`.
- Encerramento e recuperação são funções puras explícitas, não timers nem efeitos colaterais.

## Task 1 result

- `TemporaryModifier` now accepts `ConditionDuration` and shared duration helpers advance/remove conditions and modifiers without mutation.
- `advanceSessionDurations` handles round expiry; `endSessionScene` handles scene expiry; `recoverSessionState` handles until-recovery expiry.
- `advanceConditionDurations` remains the condition-only compatibility API.
- `npm test -- --run src/modules/session-state/domain/session-state.test.ts`: 60 passed.
- `npm run type`: passed.

## Task 2 result

- Public barrel exports `advanceSessionDurations`, `endSessionScene`, and `recoverSessionState`.
- RED: public test failed because `advanceSessionDurations` was not exported.
- GREEN: `npm test -- --run src/modules/session-state/index.test.ts`: 1 passed.
- `npm run type`: passed.

## Task 3 result

- Independent/manual review found no additional blocking issue; duration variants, selective expiry, legacy normalization, immutability and preserved fatigue were checked.
- Obsidian notes updated in `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` and `10 Backlog Priorizado - Plataforma M&M.md`.
- `npm test -- --run src/modules/session-state`: 61 passed.
- `npm test -- --run`: 253 passed.
- `npm run type`: passed.
- `npm run lint`: 0 errors, 4 pre-existing warnings.
- `npm run build`: passed; 18 static pages generated, with the existing edge-runtime warning.
- `git diff --check`: passed.

## Commits

- `5d04a9b feat(session-state): expire timed session effects`
- `ed237d0 feat(session-state): expose duration lifecycle API`
