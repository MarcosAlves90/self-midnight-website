# Weaken Alternate Resistance Design

**Goal:** Prevent a `Weaken` power from silently changing its resistance without the `Alternate Resistance` extra.

## Authority and scope

- Primary source: supplied English _Mutants & Masterminds Deluxe Hero's Handbook_, Chapter 6, printed pp. 188–190.
- `Weaken` normally uses Fortitude. `Alternate Resistance` changes only the resistance used by the check; the difficulty class remains the same. The source prices it at `+0` or `+1` per rank depending on whether the alternative is generally more advantageous.
- The current power options already store `enfraquecerResistencia`, but the executor accepted `vontade` without checking the modifier and only discovered invalid configuration after an attack in some paths.

## Proposed contract

`getWeakenResistance` remains the single resolver for the effective resistance:

- missing option or `fortitude` returns Fortitude;
- `vontade` is accepted only when the power has `resistencia-alternativa` applicable to `enfraquecer`;
- unsupported values remain invalid.

All Weaken entry points preflight this resolver before attack/action/roller or temporary-modifier consumption. The resistance change does not modify the CD.

## Invariants and compatibility

- Existing Fortitude Weaken powers remain unchanged.
- A power with the existing generic `resistencia-alternativa` catalog entry can select Will.
- Invalid configuration fails without mutating encounter/session inputs.
- Initial, Progressive, Simultaneous, Concentration, and Progressive Simultaneous paths share the same guard.

## Non-goals

- No automatic ranking of Fortitude versus Will, no general power-cost recalculation, no new resistance types, and no UI redesign.
