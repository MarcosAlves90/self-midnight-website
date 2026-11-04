# Split Weaken Composition

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 186 (physical PDF page 187), defines Weaken as a
close attack followed by Fortitude or Will resistance against `10 + Weaken
rank`; a failed save removes points from the selected trait up to the Weaken
rank. Chapter 6, p. 196 (physical PDF page 197), defines Split as assigning the
effect's ranks between explicit targets and states that the effect works on
each target at its reduced rank.

## Scope

Compose the existing Split attack contract with the initial Weaken pipeline.
The caller supplies each target's rank allocation, selected trait, resistance
modifiers and optional Insubstantial state.

## Contract

`executePowerSplitWithWeaken`:

- preflights every target through the existing Weaken validation;
- makes one Split attack check per explicit target and consumes one action;
- skips resistance for misses;
- resolves Fortitude/Will and point loss at the target's allocated rank;
- chains session/events in target order.

Progressive and Concentration are rejected because their later maintenance
checks need a persisted per-target agenda and duration contract. Multiattack,
Homing and Reaction interactions remain separate.

## Invariants

- A miss never rolls Weaken resistance or removes trait points.
- The full power rank never replaces a target's Split rank allocation.
- One target's failure does not cancel later target attacks.
- Point loss remains capped by the effective allocated rank and existing
  weakened-trait state.
- Inputs are immutable and target/trait selection remains explicit.

## Acceptance criteria

- Two Split targets resolve independent attacks with resistance DCs `10 + rank`.
- Misses leave resistance/trait results null while later targets continue.
- Successful resistance failures use the existing Weaken loss and session
  event pipeline.
- Invalid maintenance combinations fail before rolling.
- Existing Weaken, Split, Multiattack and Affliction regressions remain green.
