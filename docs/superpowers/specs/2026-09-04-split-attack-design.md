# Split Attack Contract

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 196 (physical PDF page 197), defines Split as a
flat +1 cost per rank modifier. A resistible effect that normally works on one
target can be split across targets; the caller assigns at least one rank to
each target, the assigned ranks sum to the effect's rank, and each additional
Split rank enables one additional target. When an attack check is required,
the attacker makes one check against each target.

## Scope

This slice adds the reusable attack-resolution contract for explicit Split
targets. It does not infer geometry, target selection, range, cover, line of
effect, or consequence-specific resistance/application.

## Contract

`executePowerSplitAttack` receives:

- a power/effect and its existing attack rule;
- an explicit list of at least two unique targets;
- an integer `rank` allocation for every target.

The executor validates before rolling that:

- the effect has `dividido` and the number of targets is no greater than
  `Split applications + 1`;
- every target receives at least one rank and allocations sum exactly to the
  resolved effect rank;
- `reaction`, `teleguiado`, and `multiataque` compositions are rejected until
  their event/continuation contracts are defined.

One underlying action is consumed for the operation. One attack check is made
per explicit target; a miss does not cancel later target checks. The result
returns each target's allocated rank so consequence-specific executors can
reuse the attack contract without rediscovering the split.

## Invariants

- Input power, request, encounter and target definitions are not mutated.
- No target is discovered implicitly.
- No consequence or resistance save is rolled by this slice.
- Additional target checks do not consume the action a second time.
- Invalid allocations fail before the D20 roller or encounter mutation.

## Acceptance criteria

- Two-target Split resolves independent attack checks and one action.
- A higher Split rank permits the corresponding number of explicit targets.
- Invalid allocation/count/modifier combinations fail before rolling.
- Existing Multiattack and generic power attack tests remain green.
