# SDD — Area Nullify duration mode

## Authority

The primary source is the supplied English _Mutants & Masterminds Deluxe Hero's
Handbook_, Chapter 6, physical page 173. The Area paragraph says that when
an Area Nullify effect has a duration longer than instant, the player chooses
whether the effect remains in the chosen area or moves with the targets hit by
the initial effect. The book states there is no cost difference and that both
options require one Area Nullify as an Alternate Effect of the other.

This specification paraphrases the rule. It does not choose a narrative
duration, movement rate, geometry, or persistence implementation.

## Current-code evidence

- `PowerNullifyAreaRule` currently carries only `effectId` and `actionType`.
- `PowerEffectProfile` already exposes the resolved `duration` for the selected
  effect.
- `executePowerNullifyArea` validates action/range, consumes one standard
  action, rolls one shared power check, and returns per-target outcomes.
- The area executor does not maintain a zone, move a marker, or persist target
  membership. A duration mode can therefore be exposed as a declaration for a
  downstream adapter, but it must not pretend to apply that state.

## Gap

A non-instant Area Nullify can currently be executed without declaring which
of the two rule-defined scopes it uses. Consumers cannot distinguish a fixed
area from an effect that follows the initially hit targets, and a future
adapter would have to infer an unrecorded choice.

## Decision

Add the serializable union
`PowerNullifyAreaDurationMode = "chosen-area" | "initial-targets"`.
`PowerNullifyAreaRule.durationMode` is optional only for backward-compatible
instant requests. The executor resolves the selected effect profile before
consuming the action and applies these invariants:

1. `instantaneo` omits `durationMode`; supplying one is rejected.
2. Any other supported duration requires exactly one valid `durationMode`.
3. The resolved mode is echoed as `PowerNullifyAreaUseResult.durationMode`.
4. Legacy instant requests preserve their current result shape and behavior.
5. Invalid or missing mode fails before action consumption and before any roll.
6. No encounter/session mutation, zone tracking, target movement, alternate
   effect pricing, or automatic re-resolution is introduced in this slice.

The mode is a rule declaration, not a second roll or an outcome. Existing
Selective, Randomize, Side Effect, and concentration restrictions remain
unchanged.

## Acceptance criteria

- A sustained/continuous/permanent Area Nullify with `chosen-area` returns that
  mode and still uses one shared power check.
- The same durations accept `initial-targets` and echo it unchanged.
- A non-instant request without a mode is rejected before its roller is called.
- An instant request with a mode is rejected before its roller is called.
- Existing instant Area Nullify tests remain green without request changes.
- The type and mode are available through the public `power-uses` barrel.

## Explicit non-goals

This slice does not implement geometry, entrants/leavers, target movement, a
persistent effect ledger for areas, Alternate Effects, duration clocks, UI,
import/export migration, or a cost-calculation change. Those remain distinct
backlog items until a contract for state and event ownership exists.
