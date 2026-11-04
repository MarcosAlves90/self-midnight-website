# Design: Absent Ability in Multiattack/Split Weaken

## Context

Single-target Weaken already exposes an opt-in outcome that can identify an
automatic failure caused by an absent Fortitude/Will ability. The Multiattack
and Split Weaken composers still call the legacy after-hit resolver directly,
so a target character supplied to those composers cannot carry that outcome
per target.

## Primary rule source

The supplied English Mutants & Masterminds Deluxe Hero's Handbook says:

- Chapter 3, p. 109: a creature lacking an ability automatically fails a check
  requiring that ability.
- Chapter 6, p. 186: Weaken uses Fortitude by default or Will with Alternate
  Resistance, and a failed resistance check applies the Weaken consequence.
- Chapter 6, p. 195: Multiattack makes an attack check for each target and
  applies the effect independently.
- Chapter 6, p. 196: Split divides the effect ranks among targets; each target
  uses its allocated rank.

The book does not define a numeric Weaken loss or degree for an automatically
failed check caused only by an absent ability. The existing single-target
contract therefore reports `automatic-failure` and `consequence: not-applied`
without inventing a trait loss.

## Decision

Add optional `targetCharacter` to each Multiattack/Split Weaken target and add
parallel outcome executors:

- `executePowerMultiattackWithWeakenOutcome`
- `executePowerSplitWithWeakenOutcome`

Each executor performs the existing attack sequence once. After each hit it
uses the shared Weaken after-hit outcome boundary:

- absent Fortitude/Will yields a per-target automatic-failure result;
- the resistance d20 and Weaken consequence are skipped for that target;
- resistance temporary modifiers are consumed once, preserving session event
  semantics;
- eligible targets use the normal resolver and character modifier;
- miss remains a resolved target with no resistance;
- Multiattack keeps the full effect rank;
- Split keeps each attack's reduced rank.

The existing legacy executors remain available and preserve their result shape.
Target character data is propagated into Secondary/Homing request payloads but
those later executors are not changed by this slice.

## Non-goals

- No Damage/Toughness absent-ability reinterpretation.
- No Homing retry outcome, Secondary maintenance, Progressive maintenance,
  Concentration maintenance, UI, persistence, or remote caller.
- No synthetic degree, trait loss, condition, or schedule for automatic
  failure.

## Acceptance criteria

1. Multiattack distinguishes an absent-ability target from a normal target in
   the same action and does not roll resistance for the absent target.
2. Split does the same while preserving each allocated rank in the normal
   resistance difficulty.
3. Misses do not produce resistance or automatic failure.
4. Eligible character targets use the projected Fortitude/Will modifier.
5. The legacy Multiattack/Split executors and barrel remain compatible.
