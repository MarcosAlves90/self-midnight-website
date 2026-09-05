# Reaction Dispatch Audit Diff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce deterministic append-only audit candidates by diffing two reaction-dispatch state snapshots.

**Architecture:** Reuse the current audit projection for both states, compare entries by dispatch ID and all projected fields, then return immutable snapshot pairs classified as created, updated, or removed. Adapters remain responsible for persistence, time, revisions and transport.

**Tech Stack:** TypeScript, Vitest, existing encounter-state audit projection and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-audit-diff-design.md`

## Global Constraints

- Do not mutate either state or add I/O, clocks, loggers or revisions to the domain.
- Compare only the minimal audit projection; never expose the full power-use result.
- Do not infer the reducer event that caused a snapshot difference.
- Use TDD RED/GREEN and preserve legacy projection normalization.

---

- [x] Add focused RED tests for created, updated, removed and unchanged snapshots.
- [x] Implement deterministic comparison and snapshot-pair types.
- [x] Export the diff publicly while retaining the existing projection contract.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [ ] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
