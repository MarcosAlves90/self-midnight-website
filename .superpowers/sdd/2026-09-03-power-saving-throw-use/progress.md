# SDD ledger — power saving throw use

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Uso puro e validação compartilhada | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `power-use-validation` será a única validação de vínculo entre `Power` e efeito.
- `executePowerSavingThrow` delegará resolução e ação a `executeSavingThrow`.
- Consequência continua em `combat-consequences` e deve ser escolhida pelo efeito.

## Task 1 result

- Extracted `getPowerEffect` as the shared validation for attack and saving-throw power uses.
- Added `executePowerSavingThrow`, which builds an explicit `SavingThrowRequest` and delegates execution/action consumption to `executeSavingThrow`.
- `npm test -- --run src/modules/power-uses/domain/execute-power-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts`: 8 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `executePowerSavingThrow`, `PowerSavingThrowRule`, `PowerSavingThrowUseRequest` and `PowerSavingThrowUseResult` from `src/modules/power-uses`.
- `npm test -- --run src/modules/power-uses/index.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts`: 10 passed.
- `npm run type`: passed.

## Task 3 result

- Local review completed; power-effect linkage is shared between attack and saving-throw uses, with no editorial inference or build mutation.
- Updated Obsidian notes `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` and `10 Backlog Priorizado - Plataforma M&M.md` with the operational saving-throw boundary and remaining gaps.
- Full validation: `npm run type` passed; `npm run lint` passed with 0 errors and 4 pre-existing warnings; `npm test -- --run` passed with 57 files and 320 tests; `npm run build` passed with 18 generated pages; `git diff --check` passed.
