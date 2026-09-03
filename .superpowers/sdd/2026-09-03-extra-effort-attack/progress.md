# SDD ledger — extra effort attack

## Identity

- Branch: `release/general`
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-attack-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-attack.md`
- Scope: compose the extra-effort `bonus` benefit with a real attack execution.

## Task matrix

| Task | Status |
| --- | --- |
| Domain composition and invariants | complete |
| Public barrel API and regression | complete |
| Obsidian gap/backlog documentation | complete |
| Independent validation | complete |

## Decisions

- Reuse `executeExtraEffortBonus` and `executeAttack`; do not duplicate modifier, roll, or action-resolution logic.
- Require the extra-effort participant to equal the attack attacker before consuming the session resource.
- Append the returned modifier to a new modifier list; do not persist the contextual bonus on the attack or power.
- Return top-level `session` and `encounter` alongside nested results so callers can continue both state machines.
- Preserve atomicity at the orchestration boundary: a failed attack must not expose the locally consumed session.

## Evidence

- Red: the focused test initially exposed missing integration behavior and incorrect result/export assumptions.
- Green: focused run passed 3 files and 21 tests, including 4 new domain cases and 1 public barrel regression.
- Implementation commit: `cbd0d61 feat(extra-effort): integrate bonus with attacks`.

## Verification

- Full test suite: 91 files, 592 tests passed.
- Typecheck: `npm run type -- --pretty false` passed.
- Lint: `npm run lint` passed with the repository's configured zero-warning gate.
- Build: `npm run build` passed.
- Diff: `git diff --check` passed.

## Closure

- Code and documentation are ready to publish on `origin/release/general`.
- `origin/main` remains unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
