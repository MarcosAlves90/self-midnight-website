# Split Secondary Effect Composition

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 196 (physical PDF page 197), defines Split as
making the effect work on each target at its reduced rank. The same page
defines Secondary Effect as a delayed application at the end of the attacker's
next turn, with a normal resistance check and no new attack; Secondary Effects
do not stack.

## Scope

Compose the existing Split + Damage pipeline with the existing explicit
Secondary Damage resistance request. A successful initial hit emits one
scheduled request per target, carrying that target's allocated damage rank.

## Contract

`executePowerSplitWithDamageResistance`:

- accepts the `efeito-secundario` modifier instead of rejecting it;
- emits one `SecondaryDamageResistanceRequest` per successful hit;
- sets the request's `damageRank` to the target's Split allocation;
- preserves the scheduler's `initialTurnKey` and does not execute the delayed
  save during the initial action;
- keeps misses free of damage resistance, consequence and secondary schedule.

`executeSecondaryPowerAttackWithDamageResistance` accepts an optional
`damageRank`; old requests default to the complete Damage profile rank.

## Invariants

- A secondary request is emitted only after an initial hit.
- One target's miss does not cancel secondary requests for later hits.
- The delayed save uses the reduced target rank, including Impervious and
  Penetrating evaluation.
- Delayed resolution consumes no new attack or initial action; scheduling is
  returned explicitly for the caller/encounter adapter.
- Inputs remain immutable and target selection remains explicit.

## Acceptance criteria

- A Split Damage hit emits one secondary request with its target rank and the
  current actor turn key.
- Misses emit no secondary request.
- The secondary executor resolves the optional reduced rank and preserves the
  legacy full-rank default.
- Existing Damage, Split and encounter scheduling regressions remain green.
