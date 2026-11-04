# Incapacitated condition runtime — Design Specification

## Authority

The supplied English _Mutants & Masterminds Deluxe Hero's Handbook_ is the
normative source. Chapter 1, printed p. 18, defines `Incapacitated` as
`Defenseless`, `Stunned`, and `Unaware`. The same page defines `Dying` as an
incapacitated character near death; the application uses `moribundo` for that
condition. Chapter 1, printed pp. 17–18, defines the effects of those three
basic conditions.

## Current-code evidence

- `applyDamageResistanceConsequences` and Affliction already write
  `incapacitado` and `moribundo` condition instances.
- `getSessionActionRestriction` recognizes `tonto`, `atordoado`,
  `stunned`, and the previously closed `adormecido`/`asleep`, but not the
  incapacitated conditions.
- `getActiveDefenseCondition` derives `indefeso` from explicit
  `indefeso` and sleep only.
- `getSessionAwareness` derives `unaware` from sleep only.
- `projectCharacterToughness` checks raw condition IDs to disable Defensive
  Roll, so a derived Defenseless state can still be inconsistent there.

## Goal

Make the existing incapacitating conditions obey the rule wherever the runtime
already exposes a derived projection:

1. `incapacitado`/`incapacitated` and `moribundo`/`dying` produce the
   existing `"stunned"` action restriction.
2. The same conditions produce the existing `"indefeso"` active-defense
   projection.
3. The same conditions produce the existing `"unaware"` awareness projection.
4. Defensive Roll consumes the same active-defense projection instead of
   maintaining a second condition list.

## Contract

`isIncapacitatingCondition(conditionId)` is a pure, compatibility-aware
predicate over the four serialized identifiers. Consumers compose it with the
existing sleep predicate. No new condition instance is emitted, and no
condition is removed or rewritten.

The existing action, defense, awareness, and toughness return types remain
unchanged. This keeps callers and persisted session state backward compatible.

## Invariants

- Derived implications are read-time projections; session input remains
  immutable.
- `moribundo` is treated as incapacitating because the source defines Dying as
  incapacitated; its Fortitude/death progression remains unchanged.
- Explicit conditions and sleep retain their current precedence and behavior.
- Defensive Roll is inactive whenever the projected active-defense state is
  not normal, including vulnerable and defenseless.
- No new behavior is inferred for `paralisado`, `surpreso`, `morto`, or
  physical/mental-action distinctions.

## Explicit non-goals

- No automatic death checks, recovery, stabilization, or condition migration.
- No new database/schema format or UI behavior.
- No generalized condition engine beyond the shared incapacitating predicate.
- No changes to attack critical-hit adjudication; consumers of the existing
  `defenseless` target flag remain responsible for that rule.

## Acceptance criteria

- Incapacitated and Dying block every existing encounter action type through
  the current stunned guard.
- They project active defenses to zero and expose `unaware`.
- Defensive Roll is disabled for both conditions.
- English compatibility IDs behave identically to the Portuguese IDs.
- Non-incapacitating conditions and damage progression retain their behavior.
- RED/GREEN focused tests, regression, typecheck, lint, formatting, diff check,
  and build pass.
