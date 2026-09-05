# Reaction Dispatch Lease Expiry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide a pure adapter boundary that plans releases for expired reaction-dispatch claims without placing time or scheduling policy in the reducer.

**Architecture:** Keep `EncounterState` unchanged with respect to timestamps. An external lease and an adapter-supplied expiry policy are validated by a pure domain function, which returns deterministic release payloads only for still-active matching claims. The existing reducer remains responsible for applying those releases idempotently.

**Tech Stack:** TypeScript, Vitest, existing encounter-state reducer and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-lease-expiry-design.md`

## Global Constraints

- Do not call `Date.now`, access a scheduler, perform I/O, or mutate the reducer from the planner.
- A lease can release only the exact active `claimId` recorded in the state.
- Treat lease expiry as platform infrastructure; do not present it as a Mutants & Masterminds rule.
- Use TDD RED/GREEN and preserve legacy encounter behavior.

---

- [x] Add focused RED tests for stale, fresh, future, mismatched, missing, pending and completed leases.
- [x] Add validation for lease and expiry-policy inputs, including duplicate dispatch IDs.
- [x] Implement pure deterministic release planning and export its types/function.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [x] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
