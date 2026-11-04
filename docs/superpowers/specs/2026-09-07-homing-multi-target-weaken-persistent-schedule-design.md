# Design: persistent Homing + multi-target Weaken schedule

**Date:** 2026-09-07  
**Status:** approved for implementation  
**Primary rule source:** _Mutants & Masterminds Deluxe Hero's Handbook_, English PDF, Chapter 6, printed pp. 186, 193 and 195

## Problem

The multi-target Weaken executor already carries an `effectRank` per target
and applies the resistance result to the session ledger. The turn coordinator
currently receives those retries only through transient options, so a missed
Homing target can be lost when the next turn is advanced without repeating the
options.

## Rule and evidence boundary

- Weaken uses Fortitude or Will against `10 + Weaken rank`; on failure, the
  affected trait loses the difference between the resistance result and the DC,
  capped by the Weaken rank. Multiple failed checks accumulate up to that
  maximum (p. 186).
- Homing retries at the start of the next turn as a free action, with one check
  per round and one additional chance per rank (p. 193).
- Multiattack against multiple targets resolves one independent attack check per
  target; a miss against one does not stop the others (p. 195).
- The persistent queue is transport architecture. It must preserve the
  executor's `effectRank`, selected trait and weakened-trait ledger behavior;
  it does not add a rule or infer target selection.

## Decision

Implement a dedicated `HomingMultiTargetWeakenSchedule`. It cannot be reduced
to the Damage or Affliction envelopes because each queue entry includes
`effectRank`, `traitId` and recovery-policy fields used by Weaken validation and
the session ledger.

Each entry contains:

```ts
{
  id: string;
  occurrenceId?: string;
  request: PowerHomingMultiTargetWeakenRequest;
  targetId: string;
  dueTurnKey: string;
}
```

Invariants:

- `request.nextTurnKey === dueTurnKey`.
- `targetId` is one of `request.uses`, all entries share actor/power/effect,
  and each entry keeps its positive `effectRank`.
- Actor and selected target remain encounter participants.
- Consuming a due entry removes only that occurrence; other target entries stay
  pending.
- After a retry, only the same target is re-enqueued when `result.homing`
  still contains it. The caller chooses other targets explicitly.
- Existing transient options remain supported; persisted entries run first and
  use the same free-action executor and session ledger.

## Explicit non-goals

- No generic union of Damage, Affliction and Weaken schedules.
- No shared budget across target entries, automatic target selection, UI,
  authorization or lock inference.
- No changes to Progressive Weaken maintenance, recovery timing or object
  recovery policy.

## Compatibility and failure policy

The optional encounter field and new journal event variants preserve old states
and events. Invalid entries fail before state mutation or execution, using the
same validation boundary as the existing Weaken executor and persistent
specialized schedules.

## Verification

- Focused RED/GREEN tests for schedule invariants, reducer, journal replay and
  turn advancement.
- Full Vitest suite, typecheck, lint, Prettier, production build and
  `git diff --check`.
