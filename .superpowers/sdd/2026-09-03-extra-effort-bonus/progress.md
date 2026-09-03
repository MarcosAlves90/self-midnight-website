# SDD ledger — extra effort bonus

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-bonus-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-bonus.md`
- Scope: connect the `bonus` extra-effort benefit to a one-resolution modifier.

## Task matrix

| Task | Result |
| --- | --- |
| Domain policy and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Model the four book outcomes as deltas so the caller can append one `CheckModifier` to the current test without mutating a stored bonus.
- Require the current modifier value for upgrades/reductions and reject values outside the book's closed set.
- Record the extra-effort use and pending fatigue in `SessionState`; leave applying fatigue to the existing explicit flow.
- Keep `checkKind` in the request/result as context for the future resolver composition, without coupling this slice to a specific check executor.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 2 files and 13 tests; the domain suite contains 10 policy/invariant cases and the public barrel contains 1 contract case.
- Implementation commit: `8ad0062 feat(extra-effort): support bonus benefit`.

## Verification

- Full test suite: 85 files, 554 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
