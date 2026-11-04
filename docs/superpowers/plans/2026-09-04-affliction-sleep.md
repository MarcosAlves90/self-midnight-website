# Affliction Sleep Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the `Sonífero` replacement from degree-3 `Incapacitated` to `Asleep` in Affliction resolution.

**Architecture:** Keep the rule at the shared Affliction stage builder so normal, Progressive, and recovery paths consume one normalized condition definition. Reuse the existing modifier applicability matcher and condition catalog.

**Tech Stack:** TypeScript, Vitest, Next.js, existing powers/session domains.

**Spec:** `docs/superpowers/specs/2026-09-04-affliction-sleep-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, printed p. 196.
- Preserve `incapacitado` without `sonifero` and all non-degree-3 selections.
- Do not add generic action restriction or recovery behavior in this slice.
- Publish only to `origin/release/general`; leave `origin/main` untouched.

---

### Task 1: Add RED regression [x]

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.test.ts`

- [x] **Step 1: Add a failing Affliction contract with `sonifero` and degree-3 `incapacitado`.**
- [x] **Step 2: Run the focused test and confirm it still returns `incapacitado`.**

### Task 2: Implement shared stage normalization [x]

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`

- [x] **Step 1: Add the scoped `sonifero` modifier id.**
- [x] **Step 2: Normalize only degree-3 `incapacitado` to catalog `adormecido`.**
- [x] **Step 3: Run Affliction-focused tests and verify GREEN.**

### Task 3: Verify, document, and publish [x]

**Files:**

- Modify: `docs/superpowers/plans/2026-09-04-affliction-sleep.md`
- Modify: Obsidian task/index/gap/backlog ledgers.
- Create: Obsidian research note for Affliction Sleep.

- [x] **Step 1: Run full tests, typecheck, lint, Prettier, diff check, and build.**
- [x] **Step 2: Commit with `feat(affliction): apply sleep extra` and push `origin/release/general`.**
- [x] **Step 3: Record the commit and validation evidence in Obsidian.**
