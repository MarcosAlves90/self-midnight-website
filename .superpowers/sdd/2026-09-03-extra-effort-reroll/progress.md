# SDD ledger — extra effort reroll

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-reroll-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-reroll.md`
- Scope: connect the `reroll` extra-effort benefit to contextual check resolution.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse the pure `rerollCheck` operation so the previous resolution remains explicit and the new d20 is captured by the caller-provided roller.
- Apply `use-extra-effort` before returning the reroll, but expose no state when validation or the roller fails.
- Keep fatigue pending for the existing fatigue-application flow; do not spend or alter hero points.
- Use `turnKey` as the deterministic once-per-turn boundary already used by other extra-effort benefits.

## Evidence

- Red: the new operation was initially unavailable; the domain and public tests failed before implementation.
- Green: focused run passed 3 files and 67 tests, including 5 new domain cases and public barrel coverage.
- Implementation commit: `20df8c3 feat(extra-effort): support rerolls`.

## Verification

- Full test suite: 84 files, 543 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
