# Reversible Effects Design

## Context

The supplied English _Mutants & Masterminds Deluxe Hero's Handbook_ defines `Reversible` in Chapter 6, printed page 196: the user may remove conditions caused by the effect as a free action while the subject is within the effect's range. The examples include removing Affliction conditions and repairing Weaken damage.

The engine already records Affliction conditions and WeakenedTrait entries with the power-effect source. Damage resistance consequences also create removable conditions and a resistance penalty, but currently identify only the generic damage subsystem, so their originating effect is not recoverable.

## Decision

Add an explicit `executePowerReversible` operation that:

1. requires the selected effect to have the `reversivel` modifier;
2. requires the actor and target to be session participants;
3. requires explicit `targetInRange: true` evidence because geometry is not modeled by this domain;
4. consumes a `free` encounter action, preserving the normal action-restriction checks;
5. removes all tracked conditions, WeakenedTrait entries, and temporary modifiers whose exact effect source is the selected power/effect;
6. emits the existing removal events in deterministic session order.

Damage resistance conditions and penalties retain `damage-resistance` as their subsystem source and gain optional `effectSource` provenance. This preserves existing Damage/Cure lookup behavior while making Reversible matching precise.

## Scope and limits

- The operation is single-target and does not infer geometry, line of effect, or range distances.
- A target with no tracked consequence from the selected effect is rejected before action consumption and mutation.
- Aggregate `ParticipantSessionState.damage` cannot be reversed by source because it has no per-application ledger. Raw damage remains outside this slice; no unsafe subtraction is introduced.
- Incurable consequences remain protected by the operation only through the explicit `reversivel` capability of the selected effect; this does not add a generic bypass to unrelated effects.
- No UI, persistence, replay, automatic caller routing, or multi-target/Area behavior is added.

## Compatibility invariants

- Legacy conditions, temporary modifiers, and WeakenedTrait entries without `effectSource` remain valid.
- Existing `source` values and Damage/Cure classification remain unchanged.
- Reversible matching is exact; similarly named powers/effects cannot remove one another's consequences.
- Validation happens before consuming the free action or applying removal events.
