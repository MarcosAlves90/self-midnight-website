# Design: Character Defense Projection in Nullify

## Context

The Nullify boundary currently receives a precomputed `targetWill` or
`targetFortitude`. That keeps the legacy API small, but it cannot prove that a
defense was projected from the target character's current attributes, powers,
advantages, weakened traits, or explicit Absent Ability session state.

## Primary rule source

The supplied English Mutants & Masterminds Deluxe Hero's Handbook says:

- Chapter 3, pp. 109-110: a creature lacking an ability automatically fails a
  check requiring it; absent Stamina removes Fortitude but not Toughness, and
  absent Awareness removes Will.
- Chapter 6, p. 173: Nullify makes an opposed check of the Nullify rank against
  the targeted effect rank or the target's Will defense, whichever is higher;
  Alternate Resistance may use Fortitude instead.

This slice applies the comparison rule literally. An absent target defense is
not converted into an automatic Nullify failure: it is unavailable for the
`max(effect rank, defense)` comparison, so the effect rank remains the
opposition. The book does not define an extra Nullify degree or a synthetic
defense for that case.

## Decision

Add an optional character projection source to `PowerNullifyTarget`:

- Existing `targetWill`/`targetFortitude` requests remain valid for callers
  that already own a trustworthy snapshot.
- A request with `targetCharacter` derives the selected defense through the
  shared `projectCharacterDefenses` boundary, including optional session and
  participant context.
- Supplying both the projected character and the matching raw defense is
  rejected as ambiguous.
- For an absent projected defense, `getTargetResistance` returns the effect
  rank with `targetResistanceKind: "effect-rank"`.
- Subject targets continue to use effect rank and do not project a user
  defense.

The behavior is shared by singular, Simultaneous, and Area Nullify because
those paths already reuse `PowerNullifyTarget` and `getTargetResistance`.

## Non-goals

- No automatic-failure outcome for Nullify.
- No Damage/Toughness absent-ability reinterpretation.
- No change to attack, retry, Concentration, Randomize, or Area geometry.
- No UI, persistence, Firebase, or remote caller.

## Invariants

1. Existing raw-defense callers keep their result and public shape.
2. Projected defenses use the same character/session projection as attacks and
   saving throws.
3. Absent Fortitude/Will never becomes a fabricated numeric defense.
4. The input target and character/session objects are not mutated.
5. The target resistance kind records whether the opposition used a defense or
   only the effect rank.

## Acceptance criteria

- RED test: a projected target with absent Awareness uses effect rank instead
  of a supplied Will defense.
- RED test: a projected target with absent Stamina uses effect rank for
  alternate Fortitude resistance.
- RED test: an eligible projected target uses the projected defense and the
  larger of defense/effect rank.
- RED test: mixed raw and projected sources are rejected before any roll.
- Regression test: subject targets and legacy raw-defense requests remain
  unchanged.
