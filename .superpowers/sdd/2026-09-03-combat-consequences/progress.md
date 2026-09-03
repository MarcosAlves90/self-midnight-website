# SDD ledger — combat consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e aplicação pura | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A consequência é explícita nesta fatia; não há inferência de rank, CD ou grau.
- `applySessionEvent` permanece a única fonte de verdade para mutar `SessionState`.
- Um salvamento resistido não emite evento nem altera estado.

## Task 1 result

- `applySavingThrowConsequence` validates the resolution and explicit consequence, maps it to one `SessionEvent`, and delegates state transition to `applySessionEvent`.
- A resisted save returns the original state with `changed: false` and no event; a failed save supports damage, fatigue and condition events.
- `npm test -- --run src/modules/combat-consequences/domain/apply-saving-throw-consequence.test.ts`: 7 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `applySavingThrowConsequence`, `SavingThrowConsequence` and `SavingThrowConsequenceResult` from `src/modules/combat-consequences`.
- `npm test -- --run src/modules/combat-consequences/index.test.ts src/modules/combat-consequences/domain/apply-saving-throw-consequence.test.ts`: 8 passed.
- `npm run type`: passed.
