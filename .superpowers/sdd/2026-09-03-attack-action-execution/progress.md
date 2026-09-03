# SDD ledger — attack action execution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Orquestrador puro | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A categoria de ação é obrigatória; não será inferida do efeito nesta fatia.
- O ataque é resolvido antes de consumir a ação para preservar atomicidade observável em erros.
- Dano e condições do acerto ficam fora do orquestrador.

## Task 1 result

- `executeAttack` validates the explicit action, resolves the attack once, and delegates action consumption to `applyEncounterEvent`.
- Hits and misses consume the declared action; invalid attacks/action types fail before consumption, while an exhausted or non-active encounter action remains unchanged.
- `npm test -- --run src/modules/combat-actions/domain/execute-attack.test.ts`: 8 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `executeAttack`, `AttackExecutionRequest` and `AttackExecutionResult` from `src/modules/combat-actions`.
- `npm test -- --run src/modules/combat-actions/index.test.ts src/modules/combat-actions/domain/execute-attack.test.ts`: 9 passed.
- `npm run type`: passed.
