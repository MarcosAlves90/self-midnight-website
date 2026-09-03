# SDD ledger — full action

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-full-action-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-full-action.md`
- Scope: model the complete action in the encounter action economy.

## Task matrix

| Task | Status |
| --- | --- |
| Aggregate type and atomic transition | complete |
| Public combat-actions regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Represent `full` as an action marker while keeping `ActionBudget` unchanged; its cost is the pair `{ standard, move }`.
- Validate both balances before cloning/decrementing so failure cannot consume only one component.
- Include `full` in turn actions, but keep `reaction` outside the turn validator and keep `free` budgetless.
- Reuse the existing action executor path so attacks and saving throws can declare a complete action without new duplicate logic.

## Evidence

- Contract phase: the design specifies the paired cost and atomic failure behavior.
- Green: focused run passed 4 files and 67 tests, including aggregate, public API and attack/saving compatibility cases.
- Implementation commit: `e8f311e feat(encounter): support full actions`.

## Verification

- Full test suite: 96 files, 621 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
