# Multiattack Affliction Composition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose explicit multi-target Multiattack with the initial Affliction
attack/resistance/stage pipeline while consuming one action.

**Architecture:** Extract a reusable Affliction post-hit resolver, delegate all
attack checks to `executePowerMultiattack`, then chain one resistance and stage
application per hit in target order.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-affliction-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source:
  Chapter 6, printed pp. 149 and 195 / PDF physical pp. 150 and 196.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve unitary Affliction, direct-save/recovery and existing Multiattack
  compositions.
- Apply TDD: each new behavior gets a failing test before production code.
- Do not infer geometry, arc, target lookup or maintenance schedules.

---

### Task 1: Reusable Affliction post-hit resolver

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`

- [x] **Step 1: Write a failing reuse test**

  Keep unitary hit behavior while exposing a post-hit contract suitable for a
  Multiattack attack result.

- [x] **Step 2: Extract the resolver**

  Reuse temporary modifiers, character save projection, resistance and stage
  application without consuming another action.

- [x] **Step 3: Run focused unitary tests**

  Confirm the existing hit/miss and validation tests remain green.

### Task 2: Multi-target Affliction executor

**Files:**

- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts`
- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover two explicit targets, one miss/one hit, configured conditions, one
  resistance per hit, target order and one action.

- [x] **Step 2: Run focused tests to verify RED**

  Confirm the multi-target Affliction executor and barrel export do not exist.

- [x] **Step 3: Implement validation and composition**

  Preflight all targets, delegate Multiattack attacks, resolve only hit
  resistances and chain immutable session/events.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm misses remain independent and no second action is consumed.

### Task 3: Boundary coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`

- [x] **Step 1: Add validation tests**

  Cover missing/empty prefixes, invalid resistance lists, duplicate targets,
  fewer than two targets and unsupported Progressive/Concentration.

- [x] **Step 2: Run focused regressions**

  Confirm invalid inputs fail before attack rolls and existing compositions do
  not regress.

### Task 4: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-multiattack-affliction-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-affliction.md`
- Add/modify: Obsidian notes under `6.1 [AI SYSTEM]`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check and build.

- [x] **Step 2: Update Obsidian**

  Record the source pages, current-code correction, compatibility boundary,
  validation, commit and next gap.

- [ ] **Step 3: Commit and push**

## Progress

Implementation and verification are complete. The remaining checklist item is
commit/push. Full gate: 155 test files / 1,197 tests, TypeScript, lint with
zero errors and four pre-existing warnings, Prettier, `git diff --check` and
production build. The next executable gap is selected after reopening the
English PDF; maintenance, Homing, Reaction, geometry and UI remain separate
contracts.

  Publish implementation and documentation to `origin/release/general`.
