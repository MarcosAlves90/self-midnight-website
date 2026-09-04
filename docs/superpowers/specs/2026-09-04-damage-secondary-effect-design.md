# Damage Secondary Effect — Design Specification

## Context

The English Mutants & Masterminds Deluxe Hero's Handbook defines `Secondary
Effect` in Chapter 6, printed page 196. An instant effect with this extra
affects the target immediately and once again on the following round at the
end of the attacker's turn. The secondary application uses the normal
resistance check, does not receive a new attack check, and secondary effects do
not stack.

The repository already resolves the primary Damage attack and resistance, but
the `efeito-secundario` catalog entry has no executable contract.

## Goal

Represent the second Damage resistance as an explicit, no-action scheduled
operation produced by a successful primary attack and executable by the caller
at the end of the attacker's following turn.

## Source authority

- Primary source: supplied English PDF, Chapter 6, printed p. 196 (local PDF
  physical page 197).
- The PDF is normative for the timing, normal resistance, and no-stacking rule.
- Existing repository APIs are evidence for compatibility and event shape, not
  authority to invent timing or automatic scheduling.

## Proposed contract

### Primary result

When the Damage power has at least one applicable `efeito-secundario` modifier
and the attack hits, the primary result exposes a
`secondaryEffect` request. A miss does not create one. The request snapshots
the actor, target, power, resistance inputs, optional character projection,
and the primary attack turn key so an adapter can schedule it explicitly.

### Secondary execution

`executeSecondaryPowerAttackWithDamageResistance`:

- validates the request and the `efeito-secundario` modifier;
- performs no attack check and consumes no encounter action;
- performs one normal Toughness resistance check using the Damage rank;
- reuses the existing Damage resistance consequences, reaction trigger, and
  Moribund follow-up semantics;
- returns the same immutable session/event style as other specialized saves.

### Turn adapter

`advanceEncounterTurn` accepts
`secondaryDamageResistances`, keyed by the attacker whose turn just ended, and
`rollSecondaryDamageResistance`. It invokes the explicit requests only for the
ending participant. It does not infer schedules, repeat requests, or resolve
the no-stacking rule implicitly; those are responsibilities of the session
adapter and future persisted effect state.

## Invariants

- The primary attack and its resistance are unchanged.
- The secondary application has no critical-hit increase from the primary
  attack and uses a normal resistance CD.
- A secondary request cannot be created by a miss.
- The secondary path does not spend an action or perform another attack roll.
- `Impervious` and `Penetrating` remain effective because the shared Damage
  resistance resolver is reused.
- No stacking, automatic scheduling, UI, persistence, replay, or multi-target
  behavior is added in this slice.

## Out of scope

- Persisting an active secondary effect in `SessionState`.
- Automatically delaying/replacing a pending secondary effect when the same
  power hits the target again.
- Homing, Multiattack, Split, Reaction, Triggered, Area, or geometry.
- UI, authorization, history, replay, and cost calculation.

## Acceptance criteria

1. A hit with `efeito-secundario` returns one explicit secondary request; a miss
   does not.
2. The secondary executor resolves one normal resistance without an attack or
   action consumption.
3. The turn adapter runs only the requests keyed by the ending attacker.
4. Secondary resistance shares Impervious/Penetrating and Damage consequence
   behavior.
5. Existing tests, typecheck, lint, formatting, diff check, and build pass.
