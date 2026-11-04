# Affliction Attack Composition Design

**Date:** 2026-09-04
**Status:** implemented and verified
**Primary rule source:** Mutants & Masterminds Deluxe Hero's Handbook, English PDF, Chapter 6, printed p. 149 (PDF physical p. 150)

## Problem

The current Affliction executor resolves the resistance check directly. The
book defines Affliction as an Attack effect: the user makes an attack and,
only after hitting, the target makes Fortitude or Will resistance against
`10 + Affliction rank`. The engine needs this contract without breaking the
existing direct-save and recovery APIs.

## Rule and evidence boundary

- Affliction is a standard-action close attack with instant duration.
- A hit imposes one of the configured conditions for the failure degree of the
  resistance check; higher degrees replace lower degrees.
- The target resists with Fortitude or Will, selected when the effect is
  acquired, against `Affliction rank + 10`.
- A missed attack does not create an Affliction resistance check.
- The existing direct-save executor remains a compatibility API for recovery,
  progressive maintenance and callers that already own the attack step; the
  new operation represents the book's initial attack step explicitly.

## Scope

### Included

1. Accept a normal `PowerAttackUseRequest` plus explicit resistance modifiers
   and a condition-instance prefix.
2. Reuse the existing Affliction stage catalog, options, cumulative behavior,
   extra conditions and Sleep mapping.
3. Resolve one resistance only after a hit, then apply the selected stage.
4. Consume one standard action for the attack.

### Explicitly excluded

- Multi-target Affliction, Progressive/Concentration maintenance, Homing,
  Reaction, geometry, automatic target/character lookup and UI behavior.

## Invariants

- Misses do not roll resistance or apply conditions.
- Resistance and stages use the same configured save/options as the existing
  Affliction domain.
- Temporary resistance modifiers are consumed only when the hit reaches the
  resistance step.
- The attack consumes one standard action; the resistance does not consume a
  second action.
- Existing direct-save, recovery and progressive APIs remain behaviorally
  compatible.

## Proposed API

```ts
export interface PowerAttackWithAfflictionRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  conditionInstanceIdPrefix: string;
  targetCharacter?: CharacterSavingThrowModifierRequest["character"];
}
```

The result exposes the attack, resistance, configured stages, applied stage,
final session, and session events.

## Verification

- focused attack-affliction and existing-affliction regression tests;
- public-barrel test;
- full Vitest suite, type, lint, Prettier, diff check and production build.

## Related notes

- [[_Pesquisa - Affliction Sleep]]
- [[_Pesquisa - Multiattack Weaken]]
- [[05 Gaps - Poderes, Limites e Resolução]]
- [[10 Backlog Priorizado - Plataforma M&M]]

## Implementation result

- `createAfflictionStages` is now a reusable public domain helper; existing
  direct-save, recovery and progressive flows continue to use the same stage
  builder.
- `executePowerAttackWithAffliction` now resolves the initial attack, performs
  the configured Fortitude/Will resistance only after a hit, consumes
  temporary modifiers at that point, applies the selected condition and
  returns the final session/event chain without consuming a second action.
- Focused coverage includes hit, miss, configured alternate resistance,
  validation-before-roll and public-barrel exposure.
- Full gate passed: 154 test files / 1,187 tests, TypeScript, lint with zero
  errors and four pre-existing warnings, Prettier, `git diff --check` and
  production build. The build retains the known non-blocking Edge Runtime
  warning.
