# SDD Progress Ledger — Cure Resurrection

- **Date:** 2026-09-03
- **Branch:** `release/general`
- **Spec:** `docs/superpowers/specs/2026-09-03-cure-resurrection-design.md`
- **Plan:** `docs/superpowers/plans/2026-09-03-cure-resurrection.md`

## Decision

The Cure executor recognizes the selected `ressurreicao` modifier and requires explicit `minutesSinceDeath`. If the value is strictly below the effective Cure rank, a CD 20 Cure check is resolved. Success replaces Morto with Incapacitado; failure consumes the Cure action and exposes a retry handoff without inventing history or consuming extra effort.

## Evidence

- RED reproduced the unsupported dead-target path, missing time window, and absent resurrection metadata.
- GREEN passed 27 focused tests across the Cure executor and public barrel.
- Full suite: 108 test files and 708 tests passed.
- Typecheck passed.
- Lint passed with 0 errors and 4 pre-existing warnings.
- Prettier check passed for changed source, tests, spec, and plan.
- Production build passed.
- `git diff --check` passed.

## Invariants

- The time window is strict and must be supplied by the caller.
- Without `ressurreicao`, Morto remains unsupported.
- Eligibility failures consume no roll or action.
- A failed attempt leaves session unchanged while consuming the declared Cure action.
- A successful transition preserves condition identity, origin, and components, clears `failureDegrees`, and sets `until-recovery`.
- Normal Cure/Energizante calls return `resurrection: null`.

## Remaining gaps

Retry enforcement and extra-effort consumption, death timestamps, Progression, other Cure extras, append-only history, persistence/synchronization, authorization, replay, and UI remain outside this slice.

## Commits

- `491fb6b feat(power-uses): support cure resurrection`
- `392783b docs: finalize cure resurrection plan`
- `af128b4 docs: publish cure resurrection ledger`
