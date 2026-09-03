# SDD ledger — extra effort power stunt

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-power-stunt-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-power-stunt.md`
- Scope: derive a temporary effect profile from a declared power alternative.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Use only `Power.alternatives` entries declared by the source power; do not accept an arbitrary external power as a stunt.
- Reuse `getPowerEffectProfile` so the alternative's effective options remain authoritative.
- Return the profile without persisting it and expose `end-of-scene-or-effect-duration` for the future encounter layer.
- Reject permanent alternative effects before applying `use-extra-effort`.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 3 files and 19 tests, including 6 domain cases and 1 public barrel case.
- Implementation commit: `f83c67b feat(extra-effort): support power stunts`.

## Verification

- Full test suite: 87 files, 567 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
