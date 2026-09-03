# SDD ledger — plan: docs/superpowers/plans/2026-09-03-combat-resolution.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contratos e adaptadores puros | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- Resultado de ataque/salvamento não aplica consequência nesta fatia.
- `effectId` ancora o contexto sem depender do modelo completo de `Power`.
- O adaptador recebe roller injetável e delega matemática a `rollCheck`.

## Task 1 result

- Implemented immutable attack and saving throw adapters with request validation and one delegated `rollCheck` per operation.
- `npm test -- --run src/modules/combat-resolution/domain/resolve-combat.test.ts`: 17 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `resolveAttack` and `resolveSavingThrow` plus combat request and resolution types from `src/modules/combat-resolution`.
- `npm test -- --run src/modules/combat-resolution/index.test.ts src/modules/combat-resolution/domain/resolve-combat.test.ts`: 20 passed.
- `npm run type`: passed.
