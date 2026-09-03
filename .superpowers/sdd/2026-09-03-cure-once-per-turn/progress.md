# SDD Progress — Cure Once Per Turn

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-once-per-turn-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-once-per-turn.md`  
**Status:** complete

## Decision

The encounter stores an optional last-turn key per participant. A shared action
consumer rejects a second Cure before consuming the declared action, then emits
an explicit `record-cure-use` event after the action succeeds. The key is
`${round}:${activeParticipantId}`; it is not derived from wall-clock time.

Both rolled Cure and automatic Stabilize use the same guard. A failed Cure roll
still reserves the participant's Cure for that turn. Older encounter states
without the optional ledger remain valid.

## TDD evidence

- RED reproduced the missing event, duplicate-use guard, failed-roll reservation,
  next-turn permission, and sharing between generic Cure and automatic Stabilize.
- GREEN: focused regression passed with 5 files and 76 tests.
- Full regression passed with 111 files and 723 tests.

## Implementation evidence

- `EncounterState.cureUseTurnByParticipant` is optional and copied without
  materializing an `undefined` property.
- `record-cure-use` validates the started encounter, active participant,
  participant existence, exact current turn key, and duplicate use.
- `consumeEncounterCureAction` checks before action consumption and records only
  after the action transition succeeds.
- `executePowerCure` and `executePowerCureStabilize` share the same consumer;
  session events and resolution contracts remain unchanged.

## Verification gate

- `npm test`: passed — 111 files, 723 tests.
- `npm run type`: passed.
- `npm run lint`: passed — 0 errors and 4 pre-existing warnings.
- Prettier targeted checks: passed for new/changed operation, test, spec, plan,
  and ledger files. Existing baseline formatting outside the added encounter
  blocks was preserved to avoid unrelated reformatting.
- `npm run build`: passed — production build completed with 18 static pages.
- `git diff --check`: passed.

## Publication

- Functional commit: `329d2de` — `feat(encounter): limit cure to once per turn`.
- Documentation commit: `35eca4c` — `docs: publish cure action ledger`.
- Target: `release/general`; `origin/main` remains untouched.

## Remaining gaps

Action reduction, retry timing after a failed Cure, Area, À Distância,
Empático, Persistente, diseases/poisons, history, persistence/synchronization,
authorization, replay, and UI integration remain outside this slice.
