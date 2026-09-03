# SDD ledger — extra effort strength

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-strength-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-strength.md`
- Scope: derive a temporary one-rank Strength increase.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Accept any integer Strength rank, including negative values, because the character model does not impose a non-negative attribute invariant.
- Return `effectiveRank` and `start-of-next-turn`; integration with damage, maneuvers and carrying capacity belongs to downstream resolvers.
- Validate the rank before applying `use-extra-effort` and preserve the input session/request.
- Avoid mutating the character build or adding speculative persistent state.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 2 files and 13 tests, including 5 domain cases and 1 public barrel case.
- Implementation commit: `387b3ce feat(extra-effort): support strength benefit`.

## Verification

- Full test suite: 90 files, 587 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
