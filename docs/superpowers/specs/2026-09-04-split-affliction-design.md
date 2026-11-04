# Split Affliction Composition

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 149 (physical PDF page 150), defines Affliction
as an attack followed by Fortitude or Will resistance against `10 + rank`.
Chapter 6, p. 196 (physical PDF page 197), defines Split as assigning the
effect's ranks between explicit targets. The engine's explicit composition
decision is that each successful Split hit uses that target's allocated rank
for the Affliction resistance; the book describes the two rules in separate
passages and does not state this composition verbatim.

## Scope

Compose the existing Split attack contract with the initial Affliction
pipeline. The caller supplies each target's rank allocation, resistance
modifiers, condition prefix and optional character projection.

## Contract

`executePowerSplitWithAffliction`:

- preflights all Affliction stage plans before rolling;
- makes one Split attack check per explicit target and consumes one action;
- skips resistance for misses;
- resolves Fortitude/Will and conditions at the target's allocated rank;
- chains session/events in target order.

Progressive and Concentration are rejected because their later maintenance
checks need a persisted per-target agenda and duration contract. Multiattack,
Homing and Reaction interactions remain separate.

## Invariants

- A miss never rolls Affliction resistance or applies a condition.
- The full power rank never replaces a target's Split rank allocation.
- One target's failure does not cancel later target attacks.
- Stage definitions remain those of the acquired Affliction; only resistance
  difficulty uses the allocated rank.
- Inputs are immutable and target selection remains explicit.

## Acceptance criteria

- Two Split targets resolve independent attacks with resistance DCs `10 + rank`.
- Misses leave resistance/application null while later targets continue.
- Conditions are applied with the existing Affliction stage pipeline.
- Invalid maintenance combinations fail before rolling.
- Existing Affliction, Split and Multiattack regressions remain green.
