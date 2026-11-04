# Reversible Effects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `Reversible` extra for tracked Affliction, Weaken, and Damage resistance consequences.

**Architecture:** Preserve existing subsystem sources, add optional exact `effectSource` provenance to tracked session state, and expose one free-action domain operation that removes only consequences owned by the selected power effect.

**Tech Stack:** TypeScript, Vitest, existing encounter/session/power domains.

**Spec:** `docs/superpowers/specs/2026-09-04-reversible-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, printed p. 196, as the primary rule source.
- Preserve legacy state and Damage/Cure source classification.
- Validate before action consumption or mutation.
- Do not reverse aggregate raw damage without source-aware ledger data.
- Publish only to `origin/release/general`; leave `origin/main` untouched.

---

### Task 1: Add RED contracts [x]

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-reversible.test.ts`

- [x] **Step 1: Add failing tests for modifier, range, source isolation, free action, and removal events.**
- [x] **Step 2: Run the focused test and confirm the missing executor/provenance behavior.**

### Task 2: Add exact consequence provenance [x]

**Files:**

- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/combat-consequences/domain/apply-damage-resistance-consequences.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`

- [x] **Step 1: Add optional `effectSource` metadata with validation and legacy compatibility.**
- [x] **Step 2: Thread the selected power/effect source into Damage resistance conditions and penalties without changing `source`.**
- [x] **Step 3: Run the focused tests and verify provenance is preserved.**

### Task 3: Implement the Reversible operation [x]

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-reversible.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Implement request validation and exact modifier/range/participant guards.**
- [x] **Step 2: Remove matching conditions, WeakenedTrait entries, and effect-owned temporary modifiers through existing events.**
- [x] **Step 3: Consume one free action and return deterministic result metadata.**
- [x] **Step 4: Run the focused tests and verify GREEN.**

### Task 4: Verify and publish [ ]

**Files:**

- Modify: `docs/superpowers/plans/2026-09-04-reversible.md`
- Modify: Obsidian task/index/gap/backlog ledgers.
- Create: Obsidian research note for Reversible.

- [ ] **Step 1: Run full tests, typecheck, lint, Prettier, diff check, and build.**
- [ ] **Step 2: Commit implementation with `feat(power-uses): support reversible effects` and push `origin/release/general`.**
- [ ] **Step 3: Record commit and validation evidence in Obsidian.**
