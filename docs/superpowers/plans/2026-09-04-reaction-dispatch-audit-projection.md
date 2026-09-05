# Reaction Dispatch Audit Projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose a stable, minimal, pure read model for the current reaction-dispatch ledger state.

**Architecture:** Add a domain projection that clones and normalizes current dispatch records, sorts them by canonical ID, and maps only the persisted execution summary. Consumers may send the projection to UI or adapters, while the reducer remains independent of loggers, clocks, networks, and full power-use payloads.

**Tech Stack:** TypeScript, Vitest, existing encounter-state reducer and Conventional Commits.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-dispatch-audit-projection-design.md`

## Global Constraints

- Do not mutate the state or expose the full `PowerUseResult`.
- Keep the projection deterministic and free of I/O, clocks, authorization and state transitions.
- Treat observability as platform infrastructure; do not present it as a Mutants & Masterminds rule.
- Use TDD RED/GREEN and preserve legacy records without `status` or `priority`.

---

- [x] Add focused RED tests for pending, claimed, completed success/failure, legacy normalization and ordering.
- [x] Implement the minimal audit entry type and pure projection.
- [x] Export the projection publicly without coupling the reducer to transport.
- [x] Run focused tests and full regression.
- [x] Run typecheck, lint, build, Prettier and `git diff --check`.
- [ ] Update the Obsidian vault with evidence and commit/push to `origin/release/general`.
