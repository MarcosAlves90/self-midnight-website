# Split Affliction Automatic Failure — Design Specification

**Status:** approved for implementation on `release/general`
**Date:** 2026-09-07

## Goal

Expose a parallel Split + Affliction execution boundary that preserves a
per-target distinction between a normal resolution and the character-sheet
automatic-failure case caused by an absent Fortitude/Will ability.

The existing `executePowerSplitWithAffliction` contract remains unchanged for
compatibility. The new boundary is additive and must not perform a second
attack roll or save roll.

## Evidence and authority

- **Book rule:** the supplied English PDF defines Affliction as a standard
  attack, resisted by Fortitude or Will, with DC `10 + rank`; the three failure
  degrees select the configured conditions and higher degrees replace lower
  ones (Chapter 6, printed pp. 145 and 149).
- **Book rule:** Split applies one resistible effect to multiple targets at
  reduced ranks; the attacker makes one attack check against each target and
  the effect works at that target's reduced rank (Chapter 6, printed p. 195).
- **Code evidence:** `executePowerSplitWithAffliction` currently calls the
  legacy `resolvePowerAfflictionAfterHit` for every hit, so its result cannot
  distinguish an automatic failure before the resistance roller.
- **Reusable code evidence:**
  `resolvePowerAfflictionAfterHitOutcome` already provides the shared
  post-hit boundary used by the Multiattack outcome API.

## Contract

Add these types beside the current Split Affliction result types:

```ts
export interface PowerSplitAfflictionTargetAutomaticFailureResult extends Omit<
  PowerSplitAfflictionTargetResult,
  "resistance" | "application"
> {
  kind: "automatic-failure";
  resistance: null;
  application: null;
  savingThrow: SavingThrowRequest;
  absentAbilities: readonly AbsentAbilityId[];
  outcome: "failed";
  consequence: "not-applied";
  explanation: string;
}

export type PowerSplitAfflictionTargetOutcomeResult =
  | (PowerSplitAfflictionTargetResult & { kind: "resolved" })
  | PowerSplitAfflictionTargetAutomaticFailureResult;

export interface PowerSplitAfflictionOutcomeUse extends Omit<
  PowerSplitAfflictionResult,
  "attacks"
> {
  attacks: readonly PowerSplitAfflictionTargetOutcomeResult[];
}

export type PowerSplitAfflictionOutcomeResult = {
  kind: "resolved";
  use: PowerSplitAfflictionOutcomeUse;
};
```

Add:

```ts
export function executePowerSplitWithAfflictionOutcome(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSplitAfflictionRequest,
  rollD20?: D20Roller,
): PowerSplitAfflictionOutcomeResult;
```

The function is public from both the domain module and
`src/modules/power-uses/index.ts`.

## Behavior and invariants

1. Validate the same request as the existing Split Affliction executor.
2. Create stages and execute `executePowerSplitAttack` exactly once.
3. For a miss, return a target result with `kind: "resolved"`, no resistance,
   no application, and no secondary/progressive/concentration side effect.
4. For a hit, invoke `resolvePowerAfflictionAfterHitOutcome` with the target's
   reduced rank and the current chained session.
5. For `automatic-failure`, return the structured saving-throw metadata with
   `resistance: null`, `application: null`, `consequence: "not-applied"`, and
   no condition or follow-up schedule. Preserve any consumed resistance
   temporaries and chain that returned session before the next target.
6. For a normal resolution, preserve the current Split behavior for
   resistance, conditions, Secondary Effect, Progressive scheduling, and
   Concentration tokens. Each follow-up uses that target's Split rank.
7. Consume one action for the whole Split use and preserve the existing attack
   roller sequence. Automatic failure suppresses only that target's resistance
   roller; it does not suppress attack checks for other targets.
8. Do not change the legacy executor, Homing retry executor, Damage/Weaken
   boundaries, effect catalogs, or the meaning of absent data. A target with
   no `targetCharacter` keeps the existing generic path.

## Out of scope

- Homing retry automatic-failure discrimination.
- New Affliction conditions or automatic selection of conditions.
- Any change to the rules for Split rank allocation or attack checks.
- UI, persistence, replay, or unrelated power effects.

## Test matrix

- One target has absent `PRO` and one eligible target resolves normally: the
  first is `automatic-failure` with no condition; the second is `resolved` and
  applies its configured stage.
- A miss remains a normal per-target result and does not consume a resistance
  roll; a later target still resolves.
- The public barrel exports the new function and outcome types.
- Existing Split Affliction tests remain green, proving the legacy contract is
  preserved.
