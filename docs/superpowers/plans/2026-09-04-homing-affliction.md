# Homing Affliction Composition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Homing retries to the initial Affliction attack without changing
the resistance/stage contract.

**Architecture:** Reuse `executePowerAttackWithAffliction` for both initial and
free-action retry attempts; expose a typed continuation and centralize retry
validation in the Affliction domain.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-homing-affliction-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source:
  Chapter 6, printed pp. 149 and 193 / PDF physical pp. 150 and 194.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve unitary Affliction, Multiattack Affliction and existing Homing
  generic/Damage/Weaken contracts.
- Apply TDD: each new behavior gets a failing test before production code.
- Do not infer senses, concealment, Countering, geometry or persisted queues.

---

### Task 1: Initial Homing continuation

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`

- [x] **Step 1: Write failing test**

  Confirm a ranged Homing Affliction miss returns the full retry request and
  remaining budget.

- [x] **Step 2: Add continuation to the result**

  Preserve the attack's existing Homing continuation without rolling
  resistance on a miss.

- [x] **Step 3: Run focused tests**

  Keep existing Affliction and attack regressions green.

### Task 2: Homing retry executor

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover retry miss, retry hit with resistance/stage, free action, active turn,
  turn key, lock break and attempt budget.

- [x] **Step 2: Run focused tests to verify RED**

  Confirm the specialized retry API does not exist.

- [x] **Step 3: Implement retry validation and composition**

  Reuse the complete request, switch only the retry action to `free`, delegate
  the attack/resistance pipeline and carry continuation after another miss.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm no double action or resistance on miss.

### Task 3: Boundary coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`

- [x] **Step 1: Add invalid retry tests**

  Cover missing/invalid budget, stale turn key, inactive actor, broken lock,
  absent Homing and budget overflow.

- [x] **Step 2: Run focused regressions**

  Confirm validation fails before roller/action and generic Homing stays intact.

### Task 4: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-homing-affliction-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-homing-affliction.md`
- Add/modify: Obsidian notes under `6.1 [AI SYSTEM]`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check and build.

- [x] **Step 2: Update Obsidian**

  Record the source pages, retry invariant, limits, validation, commit and
  next gap.

- [x] **Step 3: Commit and push**

  Publish implementation and documentation to `origin/release/general`.

## Progress

Implementation, verification and publication are complete. Full gate: 155 test
files / 1,203 tests, TypeScript, lint with zero errors and four pre-existing
warnings, Prettier, `git diff --check` and production build. The next gap is
selected after reopening the English PDF; Multiattack, maintenance, senses,
geometry and UI remain separate contracts.

Publication: `c426688` on `origin/release/general`.
