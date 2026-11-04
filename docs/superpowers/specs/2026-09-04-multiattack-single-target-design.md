# Multiattack Single-Target Design

**Date:** 2026-09-04
**Status:** implemented and verified
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 195 (PDF physical p. 196)

## Problem

The catalog already exposes `multiataque`, but the attack executors ignore its
single-target resistance adjustment. A successful attack against one target
must raise the following resistance DC by +2 for degree two and +5 for degree
three or higher.

## Rule and evidence boundary

- Multiattack applies to effects that require an attack check.
- Against one target, the attack is resolved normally; only the resistance DC
  changes after a successful attack.
- The bonus is +2 for two degrees of success and +5 for three or more; it does
  not count against power-level limits.
- Impervious is checked before this DC increase, so an attack ignored by
  Impervious remains ineffective.

## Scope

### Included

1. Detect an effect-scoped `multiataque` modifier through the existing modifier
   application rules.
2. Add the single-target resistance bonus to Damage and Weaken executions.
3. Preserve the bonus for Homing retries because each retry makes a new attack
   check before its specialized resistance.
4. Cover degrees one, two, and three-plus, effect scoping, and the Impervious
   ordering through focused tests.

### Explicitly excluded

- Multiple-target attack lists and the penalty equal to the target count.
- Covering attacks, arcs, range/line-of-effect geometry, and automatic target
  discovery.
- Multiattack composition with an attack-less Affliction save or secondary
  effect save.

## Invariants

- Without `multiataque`, every existing resistance DC is unchanged.
- Degree one adds +0, degree two adds +2, and degree three or higher adds +5.
- The attack check and action are resolved exactly once for the single target.
- Impervious uses the base effect rank before the Multiattack DC bonus.
- Requests and encounter/session state remain immutable.

## Proposed API

```ts
export function getMultiattackResistanceBonus(
  power: Power,
  effectId: string,
  attackDegree: number,
): number;
```

The helper returns zero when the effect has no applicable Multiattack and maps
the successful attack degree to the source-defined DC bonus. Specialized
executors pass that bonus only to their primary resistance check.

## Verification

- focused helper, Damage, Weaken, and Impervious tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check, and production build.

## Result

- `getMultiattackResistanceBonus` maps an effect-scoped `multiataque` modifier and the successful attack degree to the source-defined `0/2/5` resistance bonus.
- Damage and Weaken apply the bonus only to their primary resistance after the attack; Impervious still evaluates the base effect rank first.
- TDD focused verification passed with 80 tests; the full suite passed with 150 files and 1,152 tests.
- `npm run type`, Prettier, diff check, and production build passed. Lint passed with zero errors and four pre-existing warnings; the build retained the existing non-blocking Edge Runtime warning.
- Published commits: `93e370a` (`feat(powers): calculate multiattack resistance bonus`) and `f472396` (`feat(powers): apply single-target multiattack bonus`).
- The remaining boundary is intentional: multiple-target lists, target-count penalties, covering attacks, arcs, line of sight, range/geometry, automatic target discovery, and other compositions remain separate gaps.

## Related notes

- [[_Pesquisa - Multiattack]]
- [[_Pesquisa - Damage Penetrating Impervious]]
- [[_Pesquisa - Homing]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
