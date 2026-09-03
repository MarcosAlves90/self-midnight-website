# SDD ledger — saving throw action execution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Consumo compartilhado e orquestrador | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `consumeEncounterAction` será a única ponte de consumo entre ataques e salvamentos.
- A ação vem explicitamente do request; não será inferida da defesa, CD ou efeito.
- A consequência do salvamento permanece em `combat-consequences`.

## Task 1 result

- Extracted `consumeEncounterAction` as the shared private bridge used by attacks and saving throws.
- Added `executeSavingThrow`, which resolves once and consumes the explicit action through the shared bridge; invalid inputs do not consume.
- `npm test -- --run src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/combat-actions/domain/execute-attack.test.ts`: 16 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `executeSavingThrow`, `SavingThrowExecutionRequest` and `SavingThrowExecutionResult` from `src/modules/combat-actions`.
- `npm test -- --run src/modules/combat-actions/index.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/combat-actions/domain/execute-attack.test.ts`: 18 passed.
- `npm run type`: passed.
