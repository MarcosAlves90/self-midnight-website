# SDD ledger — extra effort power

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-power-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-power.md`
- Scope: derive a one-rank power-effect increase for the current turn.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse `getPowerEffectProfile` as the source of the effect's resolved rank and duration.
- Return a derived `enhancedEffect` instead of mutating `Power` or adding a persistent session modifier.
- Explicitly declare `start-of-next-turn` as the expiration contract for the future encounter integration.
- Reject permanent effects before applying `use-extra-effort` so invalid requests cannot consume the benefit.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 3 files and 17 tests, including 5 domain cases and 1 public barrel case.
- Implementation commit: `0844356 feat(extra-effort): support power benefit`.

## Verification

- Full test suite: 86 files, 560 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
