# Multiattack Weaken Composition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose explicit multiple-target Multiattack attacks with the
existing Weaken resistance and trait-loss pipeline while consuming one action.

**Architecture:** Extract the post-hit Weaken resolver from the single-target
executor, parameterize the single-target resistance bonus, and let a focused
adapter delegate the attack phase to `executePowerMultiattack` before chaining
one Weaken resolution per hit.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-weaken-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source:
  Chapter 6, printed p. 186 / PDF physical p. 187 for Weaken and printed p.
  195 / PDF physical p. 196 for Multiattack.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve ordinary single-target Weaken and generic Multiattack behavior.
- Apply TDD: every new behavior has a failing test before production code.
- Require per-target trait and resistance data; do not infer selections or
  geometry.

---

### Task 1: Extract reusable Weaken resolution

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

- [x] **Step 1: Write failing regression tests**

  Lock the existing single-target resistance bonus and trait-loss behavior
  through the extracted post-hit path.

- [x] **Step 2: Run focused tests to verify RED**

  Add the contract reference before the helper exists.

- [x] **Step 3: Extract the pure post-hit resolver**

  Reuse it from the existing single-target executor and accept an explicit
  resistance difficulty bonus so multi-target composition can pass zero.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm the existing Weaken suite remains green.

---

### Task 2: Multi-target Weaken adapter

**Files:**

- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`
- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover independent hit/miss, one action, target-order chaining, explicit
  trait selection and the public barrel.

- [x] **Step 2: Run focused tests to verify RED**

  Confirm the adapter and export do not exist.

- [x] **Step 3: Implement the adapter**

  Preflight every target, delegate attacks, and resolve Weaken only for hits
  with zero single-target Multiattack bonus.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm loss/status/session events are independent per target.

---

### Task 3: Boundary coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

- [x] **Step 1: Add validation tests**

  Cover missing trait IDs, missing resistance lists, progressive/concentration
  boundaries, alternate resistance and insubstantial rank decisions, all
  failing before the roller or action.

- [x] **Step 2: Run focused tests to verify GREEN**

  Confirm all boundaries remain explicit and immutable.

---

### Task 4: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-multiattack-weaken-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-weaken.md`
- Add/modify: Obsidian notes under `6.1 [AI SYSTEM]`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check, and build.

- [x] **Step 2: Update Obsidian**

  Record the two primary page references, extraction boundary, per-target
  contract, exact validation, commits and remaining specialized effects.

- [x] **Step 3: Commit and push**

  Publish implementation and documentation to `origin/release/general`.

## Published result

- Focused suite: 59 tests across the extracted resolver, adapter and public
  barrel.
- Full suite: 153 files and 1,179 tests passed.
- `npm run type`, lint, Prettier, `git -c core.whitespace=cr-at-eol diff
--check`, and `npm run build` passed. Lint retains four pre-existing
  warnings; build retains the non-blocking Edge Runtime warning.
- Commit: `a699142`, published on `origin/release/general`.
- Next slice: only after reopening the PDF, choose a new executable gap; the
  current nearest Multiattack gaps are Progressive/Concentration maintenance,
  Affliction, covering attack and geometry.
