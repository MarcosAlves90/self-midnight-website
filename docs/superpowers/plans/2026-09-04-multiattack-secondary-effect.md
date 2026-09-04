# Multiattack Secondary Effect Composition Implementation Plan

**Goal:** Emit explicit delayed Secondary Damage resistance requests for each
successful Multiattack target.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, pp. 195–196
(physical PDF pages 196–197).

**Branch:** `release/general`; keep `origin/main` untouched.

## Steps

- [x] Record Multiattack's independent-target rule and Secondary Effect's
      delayed-save boundary.
- [x] Add failing focused tests for per-target schedules, full rank and miss
      independence.
- [x] Emit schedules from the Multiattack Damage composition.
- [x] Run focused tests and the full verification gate.
- [x] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Result

Implemented in `4d1084a` and published to `origin/release/general`. The
composition now emits one explicit delayed request per successful target with
the complete Damage rank; misses remain independent and do not schedule a
secondary application.

## Explicit non-goals

Do not add automatic queue persistence, new geometry, Covering Attack,
Multiattack/Homing combinations, or Secondary Effect for Affliction or Weaken
in this slice.
