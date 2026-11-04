# Multiattack Affliction Composition Design

**Date:** 2026-09-04
**Status:** implemented and verified
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed pp. 149 and 195 (PDF physical pp. 150 and 196)

## Problem

The engine now represents the initial Affliction attack for one target and
Multiattack attacks against explicit multiple targets, but it does not compose
them. Calling the direct Affliction executor once per target would consume
multiple actions and would not preserve the book's independent attack checks.

## Rule and evidence boundary

- Multiattack can apply to any effect requiring an attack check and, against
  multiple targets, makes one attack check per target with a penalty equal to
  the total number of targets.
- A miss against one target does not cancel attempts against the other targets.
- Affliction applies its Fortitude-or-Will resistance only after a hit; the
  resistance DC is `10 + Affliction rank` and the configured failure stage is
  applied independently to that target.

## Scope

### Included

1. Accept at least two explicit targets, each with defense, resistance
   modifiers, target character data when available and a condition prefix.
2. Preserve Multiattack's one-action and `-N` attack penalty semantics.
3. Resolve one Affliction resistance per hit and chain session/events in target
   order; misses do not roll resistance or apply conditions.
4. Reuse the unitary Affliction stage catalog and post-hit resolver.

### Explicitly excluded

- Progressive/Concentration maintenance, Homing, Reaction, Covering Attack,
  geometry, arc/line-of-effect, range validation, automatic target lookup,
  authorization, persistence, replay and UI behavior.

## Invariants

- The input target order determines attack and consequence order.
- The total target count determines the same attack penalty for every target.
- One Multiattack standard action is consumed for the whole operation.
- A failed resistance on one target does not prevent another target's attack or
  resistance from being resolved.
- Existing unitary Affliction and direct-save/recovery APIs remain compatible.

## Proposed API

```ts
export interface PowerMultiattackAfflictionTarget {
  targetId: string;
  targetDefense: AttackTarget;
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}
```

The result exposes per-target attack/resistance/stage data, final encounter and
session state, the ordered event chain and the single action event.

## Verification

- focused tests for hit/miss independence, `-N`, one action, target-order event
  chaining, alternate resistance, validation and public-barrel exposure;
- existing unitary Affliction, Multiattack, Damage and Weaken regressions;
- full Vitest suite, type, lint, Prettier, diff check and production build.

## Related notes

- [[_Pesquisa - Affliction Attack]]
- [[_Pesquisa - Multiattack Multiple Targets]]
- [[_Pesquisa - Multiattack Damage]]
- [[_Pesquisa - Multiattack Weaken]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]

## Implementation result

- `resolvePowerAfflictionAfterHit` centralizes resistance modifiers, the
  configured Fortitude/Will save and stage application without consuming an
  action.
- `executePowerMultiattackWithAffliction` now preflights explicit targets,
  delegates the `-N` attack penalty to Multiattack, resolves resistance only
  for hits and chains session/events in target order.
- Progressive and Concentration are rejected until their multi-target
  maintenance contracts exist.
- Full gate passed: 155 test files / 1,197 tests, TypeScript, lint with zero
  errors and four pre-existing warnings, Prettier, `git diff --check` and
  production build. The build retains the known non-blocking Edge Runtime
  warning.
