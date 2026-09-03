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
| 3 | Revisão, documentação e gates | complete |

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

## Task 3 result

- Local review completed; attacks and saving throws now share `consumeEncounterAction` without duplicating the encounter budget transition.
- Updated Obsidian notes `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` and `10 Backlog Priorizado - Plataforma M&M.md` with the saving-throw action boundary and remaining gaps.
- Full validation: `npm run type` passed; `npm run lint` passed with 0 errors and 4 pre-existing warnings; `npm test -- --run` passed with 56 files and 315 tests; `npm run build` passed with 18 generated pages; `git diff --check` passed.
