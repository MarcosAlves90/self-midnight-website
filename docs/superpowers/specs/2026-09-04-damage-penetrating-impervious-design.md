# Damage Penetrating and Impervious Design

Goal: Resolve the source-backed interaction between a Damage power with Penetrating and a target with Impervious Toughness.

## Authority and scope

- Primary source: supplied English Mutants & Masterminds Deluxe Hero's Handbook, Chapter 6, printed pp. 193 and 195.
- Impervious ignores an effect whose resistance difficulty modifier is equal to or less than half the Impervious rank, rounded up.
- Penetrating lets the effect overcome that threshold to a degree: when the normal effect would be ignored, the target resists an effect at the Penetrating rank. Penetrating cannot exceed the effect rank.

## Proposed contract

Character Toughness projection exposes impervious ranks derived from applicable impenetravel modifiers on permanent Protection effects.

Damage use derives the Penetrating rank from applicable penetrante modifier applications:

- no applicable Impervious or an effect rank above the threshold uses the normal Damage rank;
- an effect at or below the threshold with no Penetrating has no resistance check or consequence;
- an effect at or below the threshold with Penetrating uses the Penetrating rank for the resistance CD;
- an invalid Penetrating rank fails before the attack.

## Invariants and compatibility

- Targets without a character projection keep the existing Damage flow.
- Attack resolution and action consumption still occur before an effect is shown to be stopped by Impervious.
- A stopped effect does not consume temporary saving modifiers or create damage consequences.
- The original power and character remain immutable.

## Non-goals

- No Multiattack, descriptor-specific Impervious, non-Toughness Impervious, UI changes, or automatic target-character lookup.
