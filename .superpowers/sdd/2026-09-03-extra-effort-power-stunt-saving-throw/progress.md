# SDD ledger — extra effort power stunt saving throw

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-power-stunt-saving-throw-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-power-stunt-saving-throw.md`
- Scope: execute a declared power-stunt alternative as a real saving throw.

## Task matrix

| Task | Status |
| --- | --- |
| Alternative resolution and saving composition | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Expose the resolved alternative Power from `executeExtraEffortPowerStunt` so the composition does not duplicate alternative lookup.
- Require the effect id in the saving rule to equal the selected alternative effect id before consuming effort.
- Pass the alternative Power to `executePowerSavingThrow`; its rank, action and difficulty rules remain centralized.
- Return top-level session and encounter transitions while preserving root power and request immutability.

## Evidence

- Contract phase: design fixes alternative identity, executor delegation and failure boundaries.
- Green: focused run passed 3 files and 26 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `1e2aa70 feat(extra-effort): execute power stunts as saves`.

## Verification

- Full test suite: 98 files, 632 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
