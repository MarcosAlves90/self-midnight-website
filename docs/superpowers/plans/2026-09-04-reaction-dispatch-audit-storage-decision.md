# Reaction Dispatch Audit Storage Decision Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Classify append-only audit writes as append, idempotent duplicate, or content conflict without performing persistence.

**Architecture:** Compare the canonical fields of an incoming audit record with an optional record already found by the adapter. Return a deterministic decision and reject mismatched logical IDs; leave writes, locks, retries and conflict resolution to the adapter.

**Tech Stack:** TypeScript, Vitest, existing reaction-dispatch audit record contract and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-audit-storage-decision-design.md`

## Global Constraints

- Never overwrite or append from the classifier; it only returns a decision.
- Treat equivalent retry as `duplicate` and same-ID content divergence as `conflict`.
- Compare fixed canonical fields and preserve input immutability.
- Treat storage policy as platform infrastructure, not a Mutants & Masterminds rule.
- Use TDD RED/GREEN and preserve existing audit envelope behavior.

---

- [x] Add focused RED tests for append, duplicate, conflict, mismatched IDs and immutability.
- [x] Implement canonical comparison and decision types.
- [x] Export the classifier publicly.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [ ] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
