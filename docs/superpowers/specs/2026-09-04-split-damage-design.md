# Split Damage Composition

**Status:** approved
**Date:** 2026-09-04

## Source rule

The supplied English Mutants & Masterminds Deluxe Hero's Handbook is the
primary source. Chapter 6, p. 196 (physical PDF page 197), defines Split as a
resistible effect whose ranks can be divided between explicit targets. Each
target receives at least one rank, the allocations use the effect's total rank,
and attack effects make one attack check against each target. The resistance
for each hit therefore uses that target's allocated effect rank.

## Scope

Compose the existing Split attack contract with the Damage resistance and
consequence pipeline. Preserve explicit target data and reuse Impervious,
Penetrating, critical effect and session-ledger behavior already defined for
single-target Damage.

## Contract

`executePowerSplitWithDamageResistance` receives the same explicit rank
allocation as `executePowerSplitAttack`, plus resistance modifiers and an
optional target character for each target. It:

- validates Damage and all target resistance inputs before rolling;
- performs one Split attack operation and one action consumption;
- skips resistance for misses;
- resolves each hit at that target's allocated rank;
- chains encounter/session/events in target order.

Secondary Effect is rejected in this slice because its second application
needs a separate no-attack timing contract for a split rank. Homing, Reaction
and Multiattack interactions remain explicit future contracts.

## Invariants

- A miss never rolls Damage resistance or applies a consequence.
- The full effect rank is never used in place of a target allocation.
- One target's consequence does not cancel later target attacks.
- Temporary save modifiers are consumed only for a hit that reaches resistance.
- Inputs remain immutable and no target is discovered implicitly.

## Acceptance criteria

- Two Split targets use their own allocated ranks in resistance DCs.
- A miss leaves resistance/consequence null while later targets still resolve.
- Impervious/Penetrating and Damage consequences reuse existing helpers.
- Invalid resistance data and unsupported Secondary Effect fail before rolling.
- Existing Split, Multiattack and single-target Damage regressions remain green.
