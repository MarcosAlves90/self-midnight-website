# Split Damage Composition Implementation Plan

**Goal:** Apply Damage resistance and consequences at each explicit Split
allocation without duplicating the existing Damage pipeline.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, p. 196
(physical PDF page 197).

**Branch:** `release/general`; keep `origin/main` untouched.

## Steps

- [x] Record the source rule, target-rank invariant and non-goals.
- [x] Add failing focused tests for per-target rank, miss independence,
      resistance/consequence chaining and validation boundaries.
- [x] Implement the composition by reusing Split attack and Damage helpers.
- [x] Export the public result/request types and add barrel coverage.
- [x] Run focused tests and the full verification gate.
- [x] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Explicit non-goals

Do not add Secondary Effect timing, Homing, Reaction, Multiattack, geometry,
range, cover, persistence, replay or UI behavior in this slice.

Publication: `73481bb` on `origin/release/general`.
