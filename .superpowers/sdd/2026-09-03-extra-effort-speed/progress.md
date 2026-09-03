# SDD ledger — extra effort speed

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-speed-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-speed.md`
- Scope: derive a temporary one-rank speed increase.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Keep the benefit at the rank layer because the character model has no canonical movement-distance field.
- Return `effectiveRank` and `start-of-next-turn` so a future movement resolver can convert and expire it in the correct context.
- Validate rank before applying `use-extra-effort`; preserve the input session and request.
- Do not persist a temporary character mutation or conflate this benefit with an Atletismo run test.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 2 files and 12 tests, including 5 domain cases and 1 public barrel case.
- Implementation commit: `b584b5e feat(extra-effort): support speed benefit`.

## Verification

- Full test suite: 89 files, 581 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
