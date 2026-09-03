# SDD Progress — Cure Extra-Effort Retry

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-extra-effort-retry-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-extra-effort-retry.md`  
**Status:** complete

## Decision

`executePowerCureRetry` is the explicit boundary for the immediate retry
authorized by Extra Effort. It requires a failed Cure result from the same
encounter turn, the same actor/target/power, and the existing Cure marker.

The operation records the specific `cure-retry` benefit in `SessionState`, then
delegates to the existing Cure resolver with a retry-only action consumer. The
ordinary path remains limited to one Cure per turn. The retry consumes the
action declared by its caller and does not invent the passage of one minute.

## TDD evidence

- RED reproduced the missing retry operation and missing `cure-retry` benefit.
- GREEN: focused retry/Cure/encounter/session/barrel set passed with 105 tests;
  the final retry suite has 6 tests, including unavailable-action preservation.
- Full regression passed with 112 files and 730 tests.

## Implementation evidence

- `ExtraEffortBenefit` and its runtime catalog now accept `cure-retry`.
- `consumeEncounterCureRetryAction` requires the first Cure marker for the
  current turn and consumes only the new action budget.
- `executePowerCureRetry` validates failure and identity before spending effort,
  rejects wrong turn/state, and shares the resurrection/generic Cure resolver.
- Duplicate retry is rejected by the existing one-Extra-Effort-per-turn rule
  before a roller call. Failed or unavailable retries expose no partial state.

## Verification gate

- `npm test`: passed — 112 files, 730 tests.
- `npm run type`: passed.
- `npm run lint`: passed — 0 errors and 4 pre-existing warnings.
- Prettier targeted checks: passed for new/changed operation, test, spec, plan,
  and type files. Existing baseline formatting in `session-state.ts` was
  preserved outside the added benefit entry to avoid unrelated reformatting.
- `npm run build`: passed — production build completed with 18 static pages.
- `git diff --check`: passed.

## Publication

- Functional commit: `d4a3565` — `feat(power-uses): allow Cure retry with extra effort`.
- Documentation commit: pending after this ledger and Obsidian synchronization.
- Target: `release/general`; `origin/main` remains untouched.

## Remaining gaps

The one-minute wait path still needs a game clock and attempt history. Action
reduction validation, Area, À Distância, Empático, Persistente,
diseases/poisons, authorization, replay, persistence/synchronization, and UI
integration remain outside this slice.
