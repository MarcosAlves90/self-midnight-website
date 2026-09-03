# SDD ledger — power attack use

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Uso puro de poder | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- O vínculo com o efeito é por `effectId` e deve existir em `Power.effects`.
- A ação é obrigatória na `PowerAttackRule`; `Effect.action` não é convertido automaticamente.
- `executeAttack` continua sendo a única implementação de resolução e consumo de ação.

## Task 1 result

- `executePowerAttack` validates the power/effect link, builds an explicit `AttackRequest`, and delegates execution to `executeAttack`.
- Effect existence and duplicate IDs are validated before rolling; action type remains supplied by the rule rather than inferred from `Effect.action`.
- `npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts`: 4 passed.
- `npm run type`: passed.

## Task 2 result

- Exposed `executePowerAttack`, `PowerAttackRule`, `PowerAttackUseRequest` and `PowerAttackUseResult` from `src/modules/power-uses`.
- `npm test -- --run src/modules/power-uses/index.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts`: 5 passed.
- `npm run type`: passed.

## Task 3 result

- Local review completed; effect linkage, duplicate IDs, build immutability and explicit action semantics were verified.
- Updated Obsidian notes `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` and `10 Backlog Priorizado - Plataforma M&M.md` with the first operational power boundary and remaining gaps.
- Full validation: `npm run type` passed; `npm run lint` passed with 0 errors and 4 pre-existing warnings; `npm test -- --run` passed with 55 files and 306 tests; `npm run build` passed with 18 generated pages; `git diff --check` passed.
