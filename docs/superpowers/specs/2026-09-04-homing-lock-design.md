# Homing Lock Design

**Date:** 2026-09-04  
**Status:** implemented and verified  
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 193 (PDF physical p. 194)

## Problem

The engine currently creates a Homing retry for every missed ranged attack. The rule has explicit lock-breaking cases: concealment effective against the tracking sense, the effect being Countered before it hits, or hitting a different target. The current attack request has no way for the caller to report an observed break, so the engine cannot suppress or reject the invalid continuation.

## Rule and evidence boundary

- Homing tracks the target using the same accurate sense as the original attack.
- A miss caused by concealment loses the lock and grants no further chances.
- If the Homing effect is Countered before it hits, remaining chances are lost.
- Hitting a different target also loses remaining chances.
- The book describes the conditions; the platform must receive them explicitly because it does not yet model senses, concealment, Countering, target selection, or geometry.

## Scope

### Included

1. Add a typed `homingBreakReason` to the attack rule with the three book-described reasons.
2. Suppress a new retry when the current attack reports a break reason.
3. Reject a previously scheduled generic, Damage, or Weaken retry whose lock has been marked broken before rolling or consuming an action.
4. Preserve the reason through specialized request wrappers and public exports.
5. Cover all break reasons at the shared layer and one guard per specialized retry path.

### Explicitly excluded

- Inferring concealment from senses, distances, cover, or geometry.
- Modeling a Counter action or target switching itself.
- Persistent retry queues, UI, replay, and authorization.

## Invariants

- A break reason never consumes a retry action or runs resistance/consequence pipelines.
- Without an explicit break reason, existing Homing behavior is unchanged.
- Invalid break values are rejected before rolling.
- Specialized Damage and Weaken requests preserve existing downstream semantics when no break is reported.
- The input request and encounter/session remain immutable.

## Proposed API

```ts
export type PowerHomingBreakReason =
  | "concealment"
  | "countered"
  | "different-target";

export interface PowerAttackRule {
  // existing fields...
  homingBreakReason?: PowerHomingBreakReason;
}
```

The generic and specialized retry executors throw a stable lock-invalid error when a scheduled request carries a break reason. A current miss carrying the reason simply returns no `homing` continuation.

## Verification

- focused generic, Damage, Weaken, and scheduler tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check, and production build.

## Result

- `PowerHomingBreakReason` now accepts the three explicit book-described lock breaks: `concealment`, `countered`, and `different-target`.
- A current miss carrying a reason no longer schedules a continuation; a queued generic, Damage, or Weaken retry carrying a reason fails before action consumption or rolling.
- TDD focused verification passed with 72 tests; the full suite passed with 149 files and 1,139 tests.
- `npm run type`, Prettier, diff check, and production build passed. Lint passed with zero errors and four pre-existing warnings; the build retained the existing non-blocking Edge Runtime warning.
- Published commits: `4227569` (`feat(combat): enforce homing lock breaks`) and `e08ea84` (`fix(powers): reject broken homing retries`).
- The remaining boundary is intentional: the caller must report the observed break; senses, concealment, Countering, target switching, geometry, persistence, UI, replay, and authorization are not inferred or modeled here.

## Related notes

- [[_Pesquisa - Homing]]
- [[_Pesquisa - Homing + Weaken]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
