# Multiattack Damage Composition Design

**Date:** 2026-09-04  
**Status:** implemented and verified
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 195 (PDF physical p. 196)

## Problem

The engine can resolve a Multiattack volley against explicit targets, but the
result currently stops at attack checks. Damage needs one resistance/consequence
pipeline for each successful target while retaining the single-action semantics
of the volley.

## Rule and evidence boundary

- Multiattack makes one attack check per target and a miss does not cancel the
  remaining checks.
- Damage resistance is resolved only for targets hit by the attack.
- The target-specific character and resistance modifiers must be supplied by
  the caller; the engine does not discover or project targets automatically.

## Scope

### Included

1. Accept explicit per-target Damage resistance modifiers and optional target
   character projections.
2. Reuse the existing Multiattack attack phase and Damage resistance/consequence
   resolver.
3. Resolve one resistance and consequence pipeline per hit, chaining session
   state and events in target order.
4. Consume one standard action for the entire volley.

### Explicitly excluded

- Multi-target Weaken, Affliction, Secondary Effect, Reaction, Fortitude checks,
  Homing, covering attacks, and geometry.
- Automatic target/character lookup or effect discovery.

## Invariants

- Missed targets receive no Damage resistance or consequence pipeline.
- A failure/success for one target does not cancel another target's attack or
  save.
- The standard action is consumed exactly once.
- Target order and immutable encounter/session chaining are preserved.
- Impervious and Penetrating use each target's base Damage rank before any
  single-target Multiattack bonus; multiple-target attacks do not add that
  single-target bonus.

## Proposed API

```ts
export interface PowerMultiattackDamageTarget extends PowerMultiattackTarget {
  resistanceModifiers: readonly CheckModifier[];
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}

export interface PowerMultiattackDamageRequest extends Omit<
  PowerMultiattackUseRequest,
  "targets"
> {
  targets: readonly PowerMultiattackDamageTarget[];
  criticalEffect?: "increased-effect";
}
```

The result exposes each target's attack, resistance, and Damage consequence,
plus the final chained encounter/session state.

## Verification

- focused multiple-target Damage and public-barrel tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check, and production build.

## Implementation result

- `executePowerMultiattackWithDamageResistance` composes the explicit-target
  attack volley with one Damage resistance/consequence pipeline per hit.
- Misses and Impervious targets do not consume a resistance roll; successful
  targets are resolved in input order and thread session events immutably.
- The adapter exposes per-target attack, resistance, consequence,
  Moribundo check and events, plus the final encounter/session state and the
  single standard-action event.
- Multi-target Secondary Effect is rejected until its own contract exists.
- Focused suite: 30 tests; full suite: 152 files and 1,169 tests. Type, lint,
  Prettier, diff check and production build passed. Lint retains four
  pre-existing warnings and build retains the non-blocking Edge Runtime
  warning.
- Published implementation: `14070f2` on `origin/release/general`.

## Related notes

- [[_Pesquisa - Multiattack]]
- [[_Pesquisa - Multiattack Multiple Targets]]
- [[_Pesquisa - Damage Penetrating Impervious]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
