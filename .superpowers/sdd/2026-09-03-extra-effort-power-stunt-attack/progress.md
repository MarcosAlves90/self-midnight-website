# SDD ledger — extra effort power stunt attack

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-power-stunt-attack-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-power-stunt-attack.md`
- Scope: execute a declared power-stunt alternative as a real attack.

## Task matrix

| Task | Status |
| --- | --- |
| Alternative resolution and attack composition | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse the alternative exposed by `executeExtraEffortPowerStunt`; do not repeat alternative lookup.
- Require the selected effect id to equal the attack rule effect id before consuming effort.
- Pass the alternative Power to `executePowerAttack`; its target, roller, hit/miss and action rules stay centralized.
- Return top-level session and encounter transitions while preserving root power and request immutability.

## Evidence

- Contract phase: design fixes alternative identity, executor delegation and failure boundaries.
- Green: focused run passed 3 files and 27 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `2a6437c feat(extra-effort): execute power stunts as attacks`.

## Verification

- Full test suite: 99 files, 637 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
