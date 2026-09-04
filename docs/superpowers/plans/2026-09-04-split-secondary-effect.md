# Split Secondary Effect Composition Implementation Plan

**Goal:** Emit explicit delayed Secondary Damage resistance requests for each
successful Split target at its allocated rank.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, p. 196
(physical PDF page 197).

**Branch:** `release/general`; keep `origin/main` untouched.

## Steps

- [x] Record Split's reduced-rank rule and Secondary Effect's delayed-save
      boundary.
- [x] Add failing focused tests for per-target schedules, reduced rank and
      miss independence.
- [x] Allow the Secondary Damage executor to accept an explicit damage rank.
- [x] Emit schedules from the Split Damage composition and export the result.
- [x] Run focused tests and the full verification gate.
- [x] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Result

Published as `e5f0c6c` plus coverage test `de528ce` on
`origin/release/general`. Focused tests pass (61);
the full suite passes with 159 files and 1,227 tests. Type checking, lint,
targeted formatting, diff check and production build also pass.

## Explicit non-goals

Do not add automatic queue persistence, new geometry, new attack rolls,
Multiattack/Homing/Reaction combinations, or Secondary Effect for Affliction
or Weaken in this slice.
