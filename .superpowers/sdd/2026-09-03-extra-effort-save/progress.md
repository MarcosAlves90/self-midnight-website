# SDD ledger — extra effort save

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-save-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-save.md`
- Scope: resolve an additional saving throw against an ongoing effect.

## Task matrix

| Task | Result |
| --- | --- |
| Domain operation and invariants | complete |
| Public barrel API and regression coverage | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Compose directly with pure `resolveSavingThrow`; the normal action executor is intentionally excluded because it consumes encounter action budget.
- Bind `participantId` to `savingThrow.targetId` so the benefit cannot be spent to make another character's save.
- Record only the extra-effort session event and pending fatigue; consequence application remains an explicit downstream operation.
- Apply the session event before rolling so participant/turn validation precedes the roller, while keeping the input state immutable.

## Evidence

- Red: the focused test could not load the missing operation module.
- Green: focused run passed 3 files and 33 tests, including 7 domain cases and 1 public barrel case.
- Implementation commit: `1b7bfcd feat(extra-effort): support additional saves`.

## Verification

- Full test suite: 88 files, 575 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with zero errors.
- Build: `npm run build` passed; routes generated successfully.
- Diff hygiene: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged by this slice.
