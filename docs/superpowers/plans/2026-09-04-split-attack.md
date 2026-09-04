# Split Attack Implementation Plan

> **For agentic workers:** follow the TDD loop and keep each step small.

**Goal:** Resolve explicit Split attack targets while preserving the underlying
effect rank allocation for future consequence-specific executors.

**Primary source:** English Mutants & Masterminds PDF, Chapter 6, p. 196
(physical PDF page 197).

**Branch:** `release/general`; never modify `origin/main`.

## Steps

- [x] Record the source rule, scope, rejection boundaries and invariants.
- [x] Add failing focused tests for two-target resolution, additional Split
  capacity, allocation validation and one-action/miss independence.
- [x] Extract/reuse the existing target attack resolver to avoid duplicating
  defenseless and critical-hit logic.
- [x] Implement `executePowerSplitAttack` and export its public contract.
- [x] Run focused tests and the full verification gate.
- [x] Update the Obsidian ledger, commit and push to `origin/release/general`.

## Explicit non-goals

Do not infer geometry, range, cover, line of effect, target selection,
resistance consequences, Homing retries, Reaction triggers, Multiattack
interaction, persistence, replay or UI behavior in this slice.

Publication: `7d1d617` on `origin/release/general`.
