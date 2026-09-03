# SDD Progress Ledger — Moribund Immediate Check

- **Date:** 2026-09-03
- **Branch:** `release/general`
- **Spec:** `docs/superpowers/specs/2026-09-03-moribund-immediate-check-design.md`
- **Plan:** `docs/superpowers/plans/2026-09-03-moribund-immediate-check.md`

## Decision

The `power-uses` attack/Dano/Resistência orchestration detects the exact event that creates a damage-sourced Moribundo and may immediately delegate Fortitude to `executeMoribundFortitudeCheck`. The opt-in modifier list and independent roller keep authorization, circumstances, and randomness explicit.

## Evidence

- RED reproduced the missing result field, missing optional-input validation, and absent state propagation.
- GREEN passed 22 focused tests across the damage-resistance domain and public barrel.
- Full suite: 108 test files and 698 tests passed.
- Typecheck passed.
- Lint passed with 0 errors and 4 pre-existing warnings.
- Prettier check passed for changed source, tests, spec, and plan.
- Production build passed.
- `git diff --check` passed.

## Invariants

- The check runs only for a newly applied damage-sourced `moribundo` event.
- Misses, resisted saves, omitted opt-in, and an existing Moribundo becoming Morto return `null` without a Fortitude roll.
- The Fortitude result session is threaded into the final result without consuming another encounter action.
- Malformed optional inputs fail before the attack roll.
- Inputs remain immutable and the existing four-argument API remains valid.

## Remaining gaps

Other Moribundo sources, later round scheduling, Cure extras, append-only history, persistence/synchronization, authorization, replay, and UI remain outside this slice.

## Commits

- `34f6196 feat(power-uses): resolve immediate moribund check`
- `f6b4714 docs: finalize immediate moribund check plan`
- `1c0e9fc docs: publish immediate moribund check ledger`
