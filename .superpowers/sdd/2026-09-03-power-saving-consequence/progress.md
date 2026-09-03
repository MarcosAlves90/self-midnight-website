# SDD ledger — power saving consequence

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição pura | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A consequência é explícita e reutiliza `applySavingThrowConsequence`.
- A ação do poder é executada antes da aplicação da consequência, sem mutar as entradas.
- A tabela automática de Aflição é uma etapa distinta e permanece disponível para composição futura.

## Task 1 result

- `executePowerSavingThrowWithConsequence` composes power saving-throw execution with explicit session consequence application.
- Failed saves update encounter and session; resisted saves keep the session unchanged while preserving the action transition.
- Invalid consequences do not expose partial encounter/session state, and all input objects remain unchanged.
- `npm test -- --run src/modules/power-uses/domain/execute-power-saving-consequence.test.ts`: 5 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `executePowerSavingThrowWithConsequence`, `PowerSavingThrowWithConsequenceRequest` and `PowerSavingThrowWithConsequenceResult` from `src/modules/power-uses`.
- `npm test -- --run src/modules/power-uses/index.test.ts src/modules/power-uses/domain/execute-power-saving-consequence.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts`: 16 passed.
- `npm run type`: passed.
