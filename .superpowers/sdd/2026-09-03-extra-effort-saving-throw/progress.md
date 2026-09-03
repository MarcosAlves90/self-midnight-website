# SDD ledger — extra effort saving throw

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-saving-throw-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-saving-throw.md`
- Scope: compose the extra-effort `bonus` benefit with a real saving throw.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Keep `executeExtraEffortSave` separate: it models the `save` benefit, while this slice models `bonus` applied to a saving throw.
- Reuse `executeExtraEffortBonus` and `resolveSavingThrow`; do not duplicate session or check-resolution rules.
- Require the extra-effort participant to equal the saving throw target, the character making the defensive test.
- Append the returned modifier to a new modifier list and do not persist it on the request or character.
- Do not consume an encounter action because the composed operation is a defensive saving throw, not a turn action.

## Evidence

- Red/contract phase: the new composition contract and its invariants were specified before the implementation path was completed.
- Green: focused run passed 2 files and 14 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `5d6466f feat(extra-effort): integrate bonus with saving throws`.

## Verification

- Full test suite: 92 files, 597 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
