# SDD Progress Ledger — Moribund Round Scheduling

- **Date:** 2026-09-03
- **Branch:** `release/general`
- **Spec:** `docs/superpowers/specs/2026-09-03-moribund-round-scheduling-design.md`
- **Plan:** `docs/superpowers/plans/2026-09-03-moribund-round-scheduling.md`

## Decision

`advanceEncounterTurn` owns the boundary where the initiative order wraps. It accepts an explicit Moribundo schedule and an injected participant-aware d20 roller, then delegates every check to `executeMoribundFortitudeCheck`. The two-argument API remains valid and returns an empty result list.

## Evidence

- RED reproduced the missing `moribundFortitude` result and missing validation for scheduled participants and roller.
- GREEN passed 9 focused tests across the turn-transition module and its public barrel.
- Full suite: 108 test files and 693 tests passed.
- Typecheck passed.
- Lint passed with 0 errors and 4 pre-existing warnings.
- Prettier check passed for the changed source and test files.
- Production build passed.
- `git diff --check` passed.

## Invariants

- Checks run only when the encounter advances into a new round.
- Declared checks run in `initiativeOrder`; omitted participants are not discovered implicitly.
- Invalid schedule entries fail before the encounter transition.
- The caller owns authorization, modifiers, randomness, and persistence; the domain does not invent them.
- Encounter, session, request, and schedule inputs remain immutable.

## Remaining gaps

The immediate Fortitude check when Dano creates Moribundo, append-only history, persistence/synchronization, authorization, replay, and UI scheduling remain outside this slice.

## Commits

- `201c863 feat(encounter): schedule moribund round checks`
- Documentation and ledger publication: pending.
