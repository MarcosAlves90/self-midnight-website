# Design: persistent Homing + multi-target Affliction schedule

**Date:** 2026-09-07  
**Status:** approved for implementation  
**Primary rule source:** _Mutants & Masterminds Deluxe Hero's Handbook_, English PDF, Chapter 6, printed pp. 149, 193 and 195

## Problem

The multi-target Affliction executor already returns a target-specific
continuation with the remaining applications and condition identity prefix.
`advanceEncounterTurn` currently accepts that continuation only through
transient options, so a missed Homing target can disappear when the next turn
is advanced without re-supplying the options.

## Rule and evidence boundary

- Affliction uses a resistance check against the chosen defense; failure by
  one, two or three degrees applies the configured condition degree, and
  higher degrees replace lower ones. The book also defines recovery for the
  first two degrees and outside recovery for the third degree (p. 149).
- Homing retries at the start of the next turn as a free action, with one check
  per round and one additional chance per rank (p. 193).
- Multiattack against multiple targets resolves one independent attack check
  per target; a miss against one target does not stop the other checks (p. 195).
- The persistent schedule is an architectural transport. It must preserve the
  executor's Affliction stage, resistance and condition-instance semantics,
  but it does not add a new game rule or infer target selection.

## Decision

Implement a dedicated `HomingMultiTargetAfflictionSchedule` now instead of a
generic union. The request payload is not interchangeable with Damage or
Weaken: Affliction carries condition-stage configuration and
`conditionInstanceIdPrefix`, while Weaken carries an effect rank and ledger
semantics. A target-specific envelope keeps those differences explicit.

Each entry contains:

```ts
{
  id: string;
  occurrenceId?: string;
  request: PowerHomingMultiTargetAfflictionRequest;
  targetId: string;
  dueTurnKey: string;
}
```

Invariants:

- `request.nextTurnKey === dueTurnKey`.
- `targetId` is one of `request.uses` and the request has a single actor,
  power and effect identity.
- The actor and selected target must remain encounter participants.
- Consuming a due entry removes only that occurrence; unrelated targets remain
  pending.
- After a retry, only the same target is re-enqueued when `result.homing`
  still contains it. The caller chooses another pending target explicitly.
- Existing transient options remain supported for compatibility; persisted
  entries execute first and use the same free-action executor.

## Explicit non-goals

- No persistent Weaken schedule in this slice.
- No generic schedule union or shared budget across target entries.
- No automatic target selection, sense/concealment inference, Counter action,
  UI, authorization, or changes to Affliction recovery timing.

## Compatibility and failure policy

The existing versioned encounter journal is reused with new event variants.
Old events and states remain valid because the new field is optional. Invalid
schedule entries fail before mutation or execution, using the same validation
style as the unitary and Damage schedules.

## Verification

- Focused RED/GREEN tests for the schedule contract, encounter reducer,
  journal replay, and turn advancement.
- Full Vitest suite, `npm run type`, `npm run lint`, Prettier check, production
  build and `git diff --check`.
