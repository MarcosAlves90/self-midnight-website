# SDD ledger — extra effort power saving throw

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-power-saving-throw-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-power-saving-throw.md`
- Scope: compose the extra-effort `power` benefit with a real power saving throw.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and enhanced difficulty | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse `executeExtraEffortPower` so permanent-effect and one-use validation remain centralized.
- Reuse `executePowerSavingThrow` so action validation/consumption and resolution remain centralized.
- Derive the default CD from the selected effect profile's rank, not only `power.rank`.
- If the caller supplied a CD, preserve its label and add the exact rank delta to its value.
- Return top-level session and encounter transitions; failed action execution does not expose the locally consumed effort.

## Evidence

- Contract phase: design fixes the composition boundary, CD delta and failure semantics.
- Green: focused run passed 2 files and 20 tests, including 5 new domain cases and 1 public barrel regression.
- Implementation commit: `97fa509 feat(extra-effort): apply power enhancement to saves`.

## Verification

- Full test suite: 97 files, 627 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
