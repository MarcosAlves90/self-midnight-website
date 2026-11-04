# Multiattack Secondary Effect Composition

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 195 (physical PDF page 196), defines
Multiattack as multiple attack checks in one standard action and allows a miss
against one target while continuing against others. Chapter 6, p. 196
(physical PDF page 197), defines Secondary Effect as a second application on
the following round at the end of the attacker's turn, with normal resistance
and no new attack; Secondary Effects do not stack.

## Scope

Compose the existing Multiattack + Damage pipeline with the existing explicit
Secondary Damage resistance request. Each successful hit emits one delayed
request using the complete Damage rank, because Multiattack does not split the
effect's rank.

## Contract

`executePowerMultiattackWithDamageResistance`:

- accepts the `efeito-secundario` modifier instead of rejecting it;
- emits one `SecondaryDamageResistanceRequest` per successful hit;
- preserves the actor turn key and leaves delayed resolution to the explicit
  encounter adapter;
- keeps misses free of damage resistance, consequence and secondary schedule.

## Invariants

- A secondary request is emitted only after a successful target hit.
- A miss does not cancel schedules for other targets.
- Every scheduled request carries the full Damage rank unless a future
  composition explicitly supplies another rank.
- Delayed resolution consumes no new attack or initial action.
- Inputs remain immutable and target selection remains explicit.

## Acceptance criteria

- Multiple successful hits emit one schedule per target with the same full rank
  and current actor turn key.
- Misses emit no secondary request while later targets continue.
- Existing Secondary Damage execution and encounter scheduling regressions stay
  green.
