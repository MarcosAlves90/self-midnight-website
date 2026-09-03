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
| 3 | Revisão, documentação e gates | complete |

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

## Task 3 result

- Local review completed; no unresolved finding remained in the composition boundary.
- Updated Obsidian notes `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` and `10 Backlog Priorizado - Plataforma M&M.md` with the explicit action boundary and remaining gaps.
- Full validation: `npm run type` passed; `npm run lint` passed with 0 errors and 4 pre-existing warnings; `npm test -- --run` passed with 53 files and 301 tests; `npm run build` passed with 18 generated pages; `git diff --check` passed.
