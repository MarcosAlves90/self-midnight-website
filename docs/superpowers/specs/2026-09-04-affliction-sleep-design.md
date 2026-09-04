# Affliction Sleep — Design Specification

## Context

The English Mutants & Masterminds Deluxe Hero's Handbook defines `Sleep` in
Chapter 6, printed page 196. Applied to an effect that causes the incapacitated
condition, the extra makes the target asleep instead whenever the effect would
normally render the target incapacitated. The extra has no cost per rank.

The repository already catalogs `sonifero` and has `adormecido` as a degree-3
Affliction option, but an Affliction configured to cause `incapacitado` does
not apply the modifier's replacement semantics.

## Goal

Make the Affliction stage builder replace an explicitly selected degree-3
`incapacitado` condition with `adormecido` when the applicable `sonifero`
modifier is present.

## Source authority

- Primary source: supplied English PDF, Chapter 6, printed p. 196 (local PDF
  physical page 197).
- The PDF is normative for the replacement relationship and cost.
- Existing condition catalogs and Affliction stage contracts are compatibility
  evidence, not a reason to broaden the rule.

## Proposed behavior

- `sonifero` is applicable only when its modifier scope includes the Affliction
  effect (or has no explicit scope, following the existing modifier matcher).
- During stage construction, only degree 3 with selected condition
  `incapacitado` changes to `adormecido`.
- Other degree selections, including an explicitly selected `adormecido`, are
  unchanged.
- The existing stage id, source, stage number, duration, additional conditions,
  resistance, and resolution flow remain unchanged.

## Invariants and limits

- The change happens before the stage is applied, so all Affliction entry
  points that share `createStages` receive the same result.
- Without `sonifero`, existing `incapacitado` behavior remains intact.
- This slice does not add action restrictions, recovery rules, immunity,
  persistence, UI, cost validation, or support for unrelated effects.

## Acceptance criteria

1. An Affliction with `sonifero` and degree-3 `incapacitado` produces
   `adormecido`.
2. An Affliction without `sonifero` still produces `incapacitado`.
3. Degree 1/2 and non-incapacitated degree-3 selections are preserved.
4. Existing entry points and the complete test/build gates remain green.
