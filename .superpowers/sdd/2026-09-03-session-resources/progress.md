# SDD ledger — plan: docs/superpowers/plans/2026-09-03-session-resources.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contratos, transições e testes de domínio | complete |
| 2 | API pública e compatibilidade | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `heroPoints` começa em 1 quando o participante entra no estado de sessão; não é persistido no build.
- `turnKey` é fornecido pelo chamador para manter `session-state` desacoplado de `encounter-state`.
- Esforço extra gera `pendingFatigue`; a aplicação é um evento separado para representar o timing posterior sem esconder consequência.

## Task 1 result

- Implemented immutable session resource transitions, safe legacy normalization, and rejection of present invalid resource fields.
- `npm test -- --run src/modules/session-state/domain/session-state.test.ts`: 39 passed.
- `npm run type`: passed.

## Task 2 result

- Added public barrel coverage for `HeroPointPurpose`, `ExtraEffortBenefit`, and `ExtraEffortState`.
- RED: `npm run type` failed with three `TS2305` errors for the missing barrel exports.
- GREEN: `npm test -- --run src/modules/session-state/index.test.ts`: 1 passed.
- `npm run type`: passed.
