# Split Affliction Composition Implementation Plan

**Goal:** Apply initial Affliction to explicit Split targets using each target's
allocated rank.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, pp. 149 and
196 (physical PDF pages 150 and 197).

**Branch:** `release/general`; keep `origin/main` untouched.

## Steps

- [x] Record the source rule, target-rank invariant and maintenance boundary.
- [ ] Add failing focused tests for target-rank resistance, miss independence,
      stage application and Progressive/Concentration rejection.
- [ ] Allow the Affliction post-hit helper to accept an explicit effect rank.
- [ ] Implement the Split + Affliction composition and export its contract.
- [ ] Run focused tests and the full verification gate.
- [ ] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Explicit non-goals

Do not add Progressive/Concentration maintenance, Multiattack, Homing,
Reaction, Secondary Effect, geometry, range, cover, persistence, replay or UI
behavior in this slice.
