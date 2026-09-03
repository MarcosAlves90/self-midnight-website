# SDD ledger — plan: docs/superpowers/plans/2026-09-03-session-resources.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contratos, transições e testes de domínio | complete |
| 2 | API pública e compatibilidade | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `heroPoints` começa em 1 quando o participante entra no estado de sessão; não é persistido no build.
- `turnKey` é fornecido pelo chamador para manter `session-state` desacoplado de `encounter-state`.
- Esforço extra gera `pendingFatigue`; a aplicação é um evento separado para representar o timing posterior sem esconder consequência.

## Task 1 result

- Implemented immutable session resource transitions, safe legacy normalization, and rejection of present invalid resource fields.
- `npm test -- --run src/modules/session-state/domain/session-state.test.ts`: 39 passed.
- `npm run type`: passed.

## Task 3 result

- A revisão do diff completo não encontrou bloqueios adicionais; foram reforçados campos próprios de `ExtraEffortState` e lookup seguro para IDs `__proto__`/`constructor`.
- Documentação Obsidian atualizada em `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md`, `08 Gaps - Complicações e Narrativa.md` e `10 Backlog Priorizado - Plataforma M&M.md`.
- `npm test -- --run src/modules/session-state`: 42 passed.
- `npm test -- --run`: 234 passed.
- `npm run type`: passed.
- `npm run lint`: 0 errors, 4 pre-existing warnings.
- `npm run build`: passed; 18 static pages generated, with the existing edge-runtime warning.
- `git diff --check`: passed.

## Commits

- `a2d8fa3 feat(session-state): add hero points and extra effort`
- `4775c31 fix(session-state): harden resource participant transitions`
- `9092aa5 feat(session-state): expose session resource API`

## Task 2 result

- Added public barrel coverage for `HeroPointPurpose`, `ExtraEffortBenefit`, and `ExtraEffortState`.
- RED: `npm run type` failed with three `TS2305` errors for the missing barrel exports.
- GREEN: `npm test -- --run src/modules/session-state/index.test.ts`: 1 passed.
- `npm run type`: passed.
