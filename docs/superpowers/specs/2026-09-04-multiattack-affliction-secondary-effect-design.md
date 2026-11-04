# Multiattack Affliction Secondary Effect

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 195 (physical PDF page 196), defines
Multiattack's multiple-target use as one independent attack check per target;
a miss does not prevent attempts against other targets. Chapter 6, p. 196
(physical PDF page 197), defines Secondary Effect for an instant effect as a
second application on the following round at the end of the attacker's turn,
with the normal resistance check and no additional attack. Secondary Effects
do not stack.

## Scope

Compose the existing Multiattack + Affliction pipeline with an explicit
delayed Affliction resistance request. Only successful initial attack checks
create a schedule. The secondary application reuses the configured Affliction
save and stages, uses the complete Affliction rank, and is resolved by the
encounter-turn adapter without an additional attack or action.

## Contract

`executePowerMultiattackWithAffliction`:

- accepts the `efeito-secundario` modifier instead of silently omitting or
  rejecting it;
- emits one `SecondaryAfflictionRequest` per successful target hit;
- exposes the same request by target and as an ordered aggregate;
- keeps misses independent and free of resistance, application, and schedule.

`advanceEncounterTurn`:

- accepts explicit Affliction secondary schedules keyed by the ending actor;
- resolves them at the end of that actor's turn with the normal save;
- consumes no new attack action and returns typed results.

## Invariants

- A schedule is created only after an initial attack hit.
- A miss against one target does not cancel schedules for other targets.
- Each schedule carries the complete effect rank and configured stages/save.
- Delayed resolution does not call the attack roller or consume an action.
- Inputs remain immutable and target selection remains explicit.

## Acceptance criteria

- Multiple successful hits produce one Affliction secondary schedule per target
  with the same actor turn key and full effect rank.
- A miss produces no Affliction resistance/application or secondary schedule.
- The encounter adapter executes the schedule with one normal resistance roll,
  applies the configured stage, and preserves existing Damage secondary and
  turn-advance behavior.

## Explicit non-goals

Do not implement automatic queue persistence, non-stacking deduplication,
Split/Homing/Reaction combinations, Secondary Effect for Weaken, geometry,
coverage, authorization, replay, or UI in this slice.
