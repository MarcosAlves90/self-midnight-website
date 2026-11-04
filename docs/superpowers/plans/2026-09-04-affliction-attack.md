# Affliction Attack Composition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Represent the initial Affliction attack and apply its configured
resistance/stage pipeline only after a hit.

**Architecture:** Reuse the existing Affliction stage builder and condition
application, add a pure post-hit resistance adapter without consuming an
additional action, and keep the direct-save APIs unchanged.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-affliction-attack-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source:
  Chapter 6, printed p. 149 / PDF physical p. 150.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve the existing direct-save, recovery and progressive Affliction APIs.
- Apply TDD: new behavior gets a failing test before production code.
- Do not infer target lookup, geometry or conditions outside the configured
  Affliction options.

---

### Task 1: Reusable Affliction stages

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.test.ts`

- [x] **Step 1: Write failing regression test**

  Expose the configured stage builder without changing existing behavior.

- [x] **Step 2: Run focused test to verify RED**

  Confirm the new export is absent.

- [x] **Step 3: Export the stage builder**

  Keep the existing direct-save caller on the same implementation.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm the existing 35 Affliction tests remain green.

---

### Task 2: Single-target attack executor

**Files:**

- Add: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Add: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover hit/miss, selected Fortitude or Will, configured stages, one action,
  session events and public-barrel exposure.

- [x] **Step 2: Run focused tests to verify RED**

  Confirm the attack executor and stage export do not exist.

- [x] **Step 3: Implement the attack adapter**

  Validate before rolling, delegate the attack, resolve resistance only after a
  hit, and apply the configured stage without a second action.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm compatibility and immutable session chaining.

---

### Task 3: Boundary coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`

- [x] **Step 1: Add validation tests**

  Cover missing resistance data/prefix, invalid effect, alternate resistance,
  Sleep and no resistance roll on miss.

- [x] **Step 2: Run focused tests to verify GREEN**

  Confirm failures happen before action or roller.

---

### Task 4: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-affliction-attack-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-affliction-attack.md`
- Add/modify: Obsidian notes under `6.1 [AI SYSTEM]`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check, and build.

- [x] **Step 2: Update Obsidian**

  Record the source page, current-code correction, compatibility boundary,
  validation, commits and next multi-target gap.

- [ ] **Step 3: Commit and push**

## Progress

Implementation and verification are complete. The remaining checklist item is
commit/push. Full gate: 154 test files / 1,187 tests, TypeScript, lint with
zero errors and four pre-existing warnings, Prettier, `git diff --check` and
production build. The build retains the known non-blocking Edge Runtime
warning. The next executable gap after publication is multi-target Affliction
composition; Progressive/Concentration scheduling, Homing and geometry remain
separate contracts.

Publish implementation and documentation to `origin/release/general`.
