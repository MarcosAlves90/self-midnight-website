# Split Affliction Composition Implementation Plan

**Goal:** Apply initial Affliction to explicit Split targets using each target's
allocated rank.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, pp. 149 and
196 (physical PDF pages 150 and 197).

**Branch:** `release/general`; keep `origin/main` untouched.

## Steps

- [x] Record the source rule, target-rank invariant and maintenance boundary.
- [x] Add failing focused tests for target-rank resistance, miss independence,
      stage application and Progressive/Concentration rejection.
- [x] Allow the Affliction post-hit helper to accept an explicit effect rank.
- [x] Implement the Split + Affliction composition and export its contract.
- [x] Run focused tests and the full verification gate.
- [x] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Result

Published as `76a486d` on `origin/release/general`. Focused tests pass (47);
the full suite passes with 158 files and 1,221 tests. Type checking, lint,
targeted formatting, diff check and production build also pass.

## Explicit non-goals

Do not add Progressive/Concentration maintenance, Multiattack, Homing,
Reaction, Secondary Effect, geometry, range, cover, persistence, replay or UI
behavior in this slice.
