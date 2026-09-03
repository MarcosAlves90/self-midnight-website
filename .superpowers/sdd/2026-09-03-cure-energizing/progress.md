# SDD Progress Ledger — Cure Energizing

- **Date:** 2026-09-03
- **Branch:** `release/general`
- **Spec:** `docs/superpowers/specs/2026-09-03-cure-energizing-design.md`
- **Plan:** `docs/superpowers/plans/2026-09-03-cure-energizing.md`

## Decision

The selected `energizante` modifier expands `executePowerCure` to recover `fatigado` and `exausto`. Fatigado costs one success degree and Exausto costs two. When another participant is healed, the removed fatigue is applied to the actor as a new, traceable condition; self-Cure cannot remove the actor's own fatigue.

## Evidence

- RED reproduced the missing fatigue capability and recoverability boundary.
- GREEN passed 23 focused tests across the Cure executor and public barrel.
- Full suite: 108 test files and 704 tests passed.
- Typecheck passed.
- Lint passed with 0 errors and 4 pre-existing warnings.
- Prettier check passed for changed source, tests, spec, and plan.
- Production build passed.
- `git diff --check` passed.

## Invariants

- Without `energizante`, fatigue conditions are not recoverable by Cure.
- Damage and Resistance penalties are processed before fatigue.
- Failed checks preserve session and create no backlash, while the declared Cure action is consumed.
- `healed` counts only conditions and penalties removed from the target.
- All session changes flow through `applySessionEvent`; inputs remain immutable.

## Remaining gaps

Ressurreição, Área, À Distância, Estabilizar, Persistente, Empático, diseases/poisons, recovery timing, append-only history, persistence/synchronization, authorization, replay, and UI remain outside this slice.

## Commits

- `a921fcb feat(power-uses): support energizing cure`
- `f1c7ba3 docs: finalize energizing cure plan`
- `0feb945 docs: publish energizing cure ledger`
