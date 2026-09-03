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
| 3 | Revisão, documentação e gates | not started |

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
