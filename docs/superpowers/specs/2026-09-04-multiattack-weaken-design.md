# Multiattack Weaken Composition Design

**Date:** 2026-09-04  
**Status:** implemented and verified
**Primary rule sources:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 186 (PDF physical p. 187) for Weaken and printed p. 195 (PDF physical p. 196) for Multiattack

## Problem

The engine resolves Multiattack attacks against explicit multiple targets and
resolves Weaken against one target, but it cannot compose the two without
spending a standard action for every target. The composition must preserve one
attack per target, then request one Weaken resistance only for each hit.

## Rule and evidence boundary

- Weaken temporarily lowers one trait chosen when the effect is acquired; a
  failed resistance loses points equal to the difference between the check and
  the DC, capped by the Weaken rank.
- Multiattack makes one attack check per target, with a penalty equal to the
  total number of targets; a miss against one target does not cancel the other
  checks.
- The +2/+5 single-target Multiattack resistance bonus is not applied to the
  multiple-target procedure.
- The target's trait and resistance data are supplied by the caller. Automatic
  trait discovery, target discovery and geometry are outside this adapter.

## Scope

### Included

1. Accept explicit per-target `traitId` and Weaken resistance modifiers.
2. Reuse the existing Multiattack attack phase and Weaken resolution rules.
3. Resolve one resistance and one weakened-trait update per successful target,
   threading immutable session state and events in target order.
4. Consume one standard action for the entire volley.
5. Preserve alternate resistance and Affects Insubstantial decisions already
   represented by the single-target Weaken contract.

### Explicitly excluded

- Progressive scheduling, Concentration maintenance, Homing, Reaction,
  Secondary Effect, Affliction, covering attacks and geometry.
- Automatic target/trait lookup, implicit character projections and UI rules.

## Invariants

- Missed targets do not roll Weaken resistance or lose trait points.
- Each target's trait loss is capped independently by the effective rank.
- A resistance result for one target does not cancel another target's attack or
  resistance.
- The standard action is consumed exactly once.
- The single-target +2/+5 resistance bonus is not added.
- Target order and immutable session/event chaining are preserved.

## Proposed API

```ts
export interface PowerMultiattackWeakenTarget extends PowerMultiattackTarget {
  traitId: string;
  resistanceModifiers: readonly CheckModifier[];
  targetIsInsubstantial?: boolean;
}

export interface PowerMultiattackWeakenRequest extends Omit<
  PowerMultiattackUseRequest,
  "targets"
> {
  targets: readonly PowerMultiattackWeakenTarget[];
}
```

The result exposes each target's attack, resistance, weakened trait, loss,
status and events, plus the final chained session/encounter state and action.

## Verification

- focused adapter, refactored single-target path and public-barrel tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check and production build.

## Implementation result

- `resolvePowerWeakenAfterHit` centralizes the post-hit resistance and trait
  loss pipeline; the single-target executor continues to pass the +2/+5
  Multiattack bonus while the multi-target adapter passes zero.
- `executePowerMultiattackWithWeaken` accepts explicit per-target trait and
  resistance data, resolves only hits, threads immutable session events and
  consumes one standard action for the volley.
- Alternate resistance and Affects Insubstantial remain supported per target;
  Progressive and Concentration are rejected until their multi-target
  scheduling/maintenance contracts exist.
- Focused suite: 59 tests; full suite: 153 files and 1,179 tests. Type, lint,
  Prettier, diff check and production build passed. Lint retains four
  pre-existing warnings and build retains the non-blocking Edge Runtime
  warning.
- Published implementation: `a699142` on `origin/release/general`.

## Related notes

- [[_Pesquisa - Multiattack]]
- [[_Pesquisa - Multiattack Multiple Targets]]
- [[_Pesquisa - Multiattack Damage]]
- [[_Pesquisa - Weaken Alternate Resistance]]
- [[_Pesquisa - Weaken Affects Insubstantial]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
