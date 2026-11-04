# Reaction Dispatch Audit History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Provide deterministic history queries and retention candidates without performing storage or deletion.

**Architecture:** Validate an external audit-record collection, query it using exact identity/time filters and a stable sort, and separately plan old `recordId`s using an adapter-supplied clock/age policy. Return copies and IDs only; leave persistence and deletion to the adapter.

**Tech Stack:** TypeScript, Vitest, existing reaction-dispatch audit record contract and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-audit-history-design.md`

## Global Constraints

- Do not perform I/O, deletion, archival, locking or retention automatically.
- Receive all clock and age values from the adapter; never read the clock.
- Keep query results limited to the existing minimal audit envelope and preserve immutability.
- Treat history/retention as platform infrastructure, not a Mutants & Masterminds rule.
- Use TDD RED/GREEN and preserve existing audit record decisions.

---

- [x] Add focused RED tests for query filters/order/limit/copies and retention boundaries.
- [x] Implement validation, deterministic history query and retention candidate planner.
- [x] Export the query/planner types and functions publicly.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [x] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
