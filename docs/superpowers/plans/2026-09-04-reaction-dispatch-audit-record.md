# Reaction Dispatch Audit Record Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a pure append-only audit envelope that adapters can persist with externally supplied event metadata.

**Architecture:** Validate adapter metadata, sort and validate the existing audit diff, then return independent records with canonical logical IDs. No clock, persistence, logger, network, reducer mutation or causal inference is added to the domain.

**Tech Stack:** TypeScript, Vitest, existing reaction-dispatch audit projection/diff and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-audit-record-design.md`

## Global Constraints

- `eventId`, revision, timestamp and source are supplied by the adapter; the function never derives them from the clock.
- Keep records limited to the minimal audit projection and preserve idempotent logical identity.
- Reject duplicate dispatch IDs in one batch and preserve input immutability.
- Treat the envelope as platform infrastructure, not a Mutants & Masterminds rule.
- Use TDD RED/GREEN and preserve existing projection/diff contracts.

---

- [x] Add focused RED tests for metadata, stable IDs, ordering, empty batches, snapshot copies and validation.
- [x] Implement the append-only record type and pure factory.
- [x] Export the record type and factory publicly.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [x] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
