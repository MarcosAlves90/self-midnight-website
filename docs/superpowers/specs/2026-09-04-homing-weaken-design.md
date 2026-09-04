# Homing + Weaken Design

**Date:** 2026-09-04  
**Status:** implemented and verified  
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 193 (physical PDF p. 194)

## Problem

The generic attack executor supports bounded Homing retries, and the Weaken executor resolves the attack, alternate resistance, effective rank, object target rules, and `WeakenedTrait` ledger. A missed Weaken attack currently returns only the generic attack result, so a later retry cannot preserve the trait selection and specialized resistance contract.

## Rule and evidence boundary

- Homing grants additional attempts after a failed ranged attack, one per application, on the user's next turn as a free action.
- The retry repeats the attack effect; for Weaken that means the normal Weaken resistance and trait ledger are resolved only after a retry hit.
- The supplied PDF does not justify applying Homing to the current Affliction operation, which is modeled as a direct saving throw rather than an attack.

## Scope

### Included

1. Preserve the full `PowerAttackWithWeakenRequest` inside a typed Homing retry.
2. Expose `executeHomingPowerAttackWithWeaken` with turn-key and configured-application guards.
3. Force retry action type to `free` and re-run Weaken resistance and `WeakenedTrait` update.
4. Add explicit `advanceEncounterTurn` scheduling with encounter/session propagation.
5. Cover initial miss, retry hit, retry miss continuation, validation, and scheduler execution.

### Explicitly excluded

- Homing + Affliction, because the current Affliction executor has no attack layer.
- Homing termination from concealment, Countered, target changes, or sensory/geometry modeling.
- Persistent storage, UI, replay, and implicit retry queues.

## Invariants

- No Weaken resistance or trait event occurs after an attack miss.
- A retry cannot execute before its exact `nextTurnKey` or with a budget above configured `teleguiado` applications.
- The retry preserves selected `traitId`, target flags, object authorization, alternate resistance, and effective rank inputs.
- A retry hit consumes no standard/move action and uses the existing immutable session events.
- A retry miss returns at most the remaining bounded continuation.

## Proposed API

```ts
export interface PowerHomingWeakenRequest {
  use: PowerAttackWithWeakenRequest;
  attemptsRemaining: number;
  nextTurnKey: string;
}

export interface PowerAttackWithWeakenResult {
  // existing fields...
  homing?: PowerHomingWeakenRequest;
}

export function executeHomingPowerAttackWithWeaken(
  encounter: EncounterState,
  session: SessionState,
  request: PowerHomingWeakenRequest,
  rollD20?: D20Roller,
): PowerAttackWithWeakenResult;
```

`AdvanceEncounterTurnOptions` gains `homingWeakens` and a matching roller; the result returns `homingWeakens` separately from generic attack-only and Homing Damage results.

## Verification

- focused Weaken and encounter scheduler tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check, and production build.

## Result

- Focused executor and scheduler tests: 44 passed.
- Full suite: 149 files and 1,133 tests passed.
- `npm run type`, lint, Prettier, and `git -c core.whitespace=cr-at-eol diff --check` passed.
- `npm run build` passed; the existing Edge Runtime static-generation warning remains non-blocking.
- Implementation commits: `c9641f5` and `e859213`, published to `origin/release/general`.

## Related notes

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Weaken Alternate Resistance]]
- [[_Pesquisa - Weaken Affects Insubstantial]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
