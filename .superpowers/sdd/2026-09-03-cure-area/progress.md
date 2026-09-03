# SDD Progress — Cure Area

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-area-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-area.md`  
**Status:** complete

## Decision

`executePowerCureArea` is an explicit multi-target boundary. It requires the
common `area` extra and a unique, ordered list of session participant IDs. One
Cure check and one encounter action serve the operation; the resulting degree
is applied independently to every target.

The existing per-target recovery transition is shared with single-target Cure,
including the order Dano → Resistência → Energizante and the backlash generated
for fatigue removed from another participant. Geometry, selection authority,
and specialized extras are intentionally not inferred here.

## TDD evidence

- RED reproduced the missing area executor, request, and barrel export.
- GREEN: focused area/Cure/encounter/barrel tests passed; the final area suite
  has 7 tests, including independent degrees, failure immutability, target
  validation, and Energizante backlash.
- Full regression passed with 113 files and 738 tests.

## Implementation evidence

- `PowerCureAreaUseRequest.targetIds` rejects empty and duplicate IDs and validates
  every target before rolling or consuming the action.
- `executePowerCureArea` performs one d20 resolution, one action consumption,
  and returns `healedByTarget` plus the aggregate `healed` count.
- Targets without recoverable conditions are no-ops when another target is
  eligible; all-target no-op requests fail before the roll.
- Ressurreição, Estabilizar, Morto targets, geometry, and authorization remain
  explicit unsupported boundaries rather than silent behavior.

## Verification gate

- `npm test`: passed — 113 files, 738 tests.
- `npm run type`: passed.
- `npm run lint`: passed — 0 errors and 4 pre-existing warnings.
- Prettier targeted checks: passed for new/changed operation, test, spec, plan,
  and index files. Existing baseline formatting outside the touched helper was
  preserved to avoid unrelated reformatting.
- `npm run build`: passed — production build completed with 18 static pages.
- `git diff --check`: passed.

## Publication

- Functional commit: `a5cf1a9` — `feat(power-uses): support Cure area targets`.
- Documentation commit: pending after this ledger and Obsidian synchronization.
- Target: `release/general`; `origin/main` remains untouched.

## Remaining gaps

Area geometry/shape, line of effect, target authorization, Area combined with
Ressurreição or Estabilizar, À Distância, Empático, Persistente, one-minute
retry timing, diseases/poisons, history, persistence/synchronization, replay,
and UI integration remain outside this slice.
