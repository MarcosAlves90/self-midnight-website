# Multiattack Multiple-Target Attack Design

**Date:** 2026-09-04  
**Status:** implemented and verified  
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 195 (PDF physical p. 196)

## Problem

The engine now applies Multiattack's single-target resistance bonus, but it
cannot resolve the multiple-target use. The book requires one attack check per
target and a penalty equal to the total number of targets, while the action is
still one standard action.

## Rule and evidence boundary

- The attacker chooses an arc and rolls once for each target in it.
- Each attack check receives a penalty equal to the total target count.
- Missing one target does not prevent attempts against the remaining targets.

## Scope

### Included

1. Accept a non-empty list of at least two target IDs and defense targets from
   the caller.
2. Validate target uniqueness and target shapes before consuming the action.
3. Apply one explicit `-targetCount` Multiattack penalty to every attack check.
4. Consume exactly one declared standard action and return one immutable attack
   result per target.
5. Preserve defenseless attack resolution for each target when requested.

### Explicitly excluded

- Inferring or validating the arc, line of sight, range, cover, or geometry.
- Automatic target discovery or target eligibility rules.
- Damage, Weaken, Affliction, or other specialized resistance/consequence
  pipelines for each hit; those will compose in later slices.
- Covering attacks and Homing composition.

## Invariants

- A target miss does not cancel other target checks.
- Invalid or duplicate target input fails before action consumption or rolling.
- The encounter action budget decreases once, regardless of target count.
- Every target check includes the same total-target penalty.
- The request and encounter state remain immutable.

## Proposed API

```ts
export interface PowerMultiattackTarget {
  targetId: string;
  targetDefense: AttackTarget;
}

export interface PowerMultiattackUseRequest extends Omit<
  PowerAttackUseRequest,
  "targetId" | "targetDefense"
> {
  targets: readonly PowerMultiattackTarget[];
}

export interface PowerMultiattackAttackResult {
  targetId: string;
  resolution: AttackResolution;
  criticalHit: boolean;
}

export interface PowerMultiattackUseResult {
  request: PowerMultiattackUseRequest;
  attacks: readonly PowerMultiattackAttackResult[];
  encounter: EncounterState;
  action: EncounterEvent;
}
```

The operation is intentionally an attack-resolution boundary. It does not
pretend that a hit has already applied Damage or another effect.

## Verification

- focused multiple-target and public-barrel tests;
- full Vitest suite;
- `npm run type`, lint, Prettier, diff check, and production build.

## Result

- `executePowerMultiattack` accepts at least two unique explicit targets,
  applies a `-targetCount` penalty to every attack check, and consumes one
  standard action for the complete volley.
- A miss does not cancel later target checks; invalid targets fail before the
  action or roller, and Homing/reaction compositions are rejected until their
  contracts exist.
- TDD focused verification passed with 32 tests; the full suite passed with
  151 files and 1,162 tests.
- `npm run type`, Prettier, diff check, and production build passed. Lint passed
  with zero errors and four pre-existing warnings; the build retained the
  existing non-blocking Edge Runtime warning.
- Published commit: `8995bba` (`feat(combat): resolve multiattack multiple targets`).
- Multiple-target Damage/Weaken consequences, covering attacks, arcs, line of
  sight, range/geometry, automatic discovery, persistence, UI, replay, and
  authorization remain outside this attack-resolution slice.

## Related notes

- [[_Pesquisa - Multiattack]]
- [[_Pesquisa - Multiattack Multiple Targets]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]
