# SDD ledger — affliction stages

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Seleção e aplicação pura | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- Os estágios são fornecidos pelo chamador; o motor não inventa condições do livro.
- `applySavingThrowConsequence` continua sendo a ponte única para `SessionState`.
- O limiar usa a magnitude do grau negativo (`-1` → grau de falha 1).

## Task 1 result

- `applyAfflictionStage` validates a non-empty declarative stage table, selects the greatest reached failure threshold, and delegates the selected condition to `applySavingThrowConsequence`.
- Resisted saves and failures below the first threshold return no-op without changing the session.
- `npm test -- --run src/modules/combat-consequences/domain/apply-affliction-stage.test.ts`: 9 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `applyAfflictionStage`, `AfflictionStage` and `AfflictionStageResult` from `src/modules/combat-consequences`.
- `npm test -- --run src/modules/combat-consequences/index.test.ts src/modules/combat-consequences/domain/apply-affliction-stage.test.ts src/modules/combat-consequences/domain/apply-saving-throw-consequence.test.ts`: 19 passed.
- `npm run type`: passed.
