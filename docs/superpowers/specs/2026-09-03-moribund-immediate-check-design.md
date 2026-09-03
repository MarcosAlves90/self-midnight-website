# Design Spec: Immediate Moribund Fortitude Check

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** `power-uses` damage + Resistance orchestration

## Context

The damage consequence layer already derives the next damage condition. When that transition creates `moribundo`, the rule requires an immediate Fortitude check (Mutantes & Malfeitores 3ª edição, Cap. 3, p. 74). The current attack pipeline stops after applying the condition, leaving the first check to a caller that may not know the transition occurred.

## Decision

Extend `executePowerAttackWithDamageResistance` with an explicit opt-in for the immediate check:

```ts
interface PowerAttackWithDamageResistanceRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  moribundFortitudeModifiers?: readonly CheckModifier[];
}

executePowerAttackWithDamageResistance(
  encounter,
  session,
  request,
  rollD20?,
  rollMoribundFortitude?,
): PowerAttackWithDamageResistanceResult
```

The result adds `moribundFortitude: MoribundFortitudeCheckResult | null`.

## Behavior contract

1. Validate the optional modifier list and optional Fortitude roller before the attack rolls.
2. Preserve the existing order: attack, Resistance, then damage consequences.
3. Run the immediate check only when the consequence emits a `moribundo` condition for the target and the request explicitly contains `moribundFortitudeModifiers` (an empty list is a valid opt-in).
4. Use `executeMoribundFortitudeCheck` as the sole condition rule; pass its resulting session through to the return value.
5. Do not run the check after a miss, a resisted save, an existing damage-sourced Moribundo becoming Morto, or when the option is omitted.
6. Keep encounter action accounting unchanged: the Fortitude check is a consequence resolution, not another player action.

## Boundaries and invariants

- The caller supplies circumstance modifiers, authorization, and randomness.
- The existing four-argument API remains valid and returns `moribundFortitude: null` when no immediate check is requested or triggered.
- No input request, encounter, or session is mutated.
- A malformed optional roller or modifier list fails before consuming an attack roll.
- Round scheduling remains owned by `encounter-session-state`; this slice covers only the immediate transition.

## Non-goals

- Fortitude scheduling at later round boundaries.
- Treatment, Cure extras, death/revival, event history, persistence, synchronization, authorization UI, or replay storage.
