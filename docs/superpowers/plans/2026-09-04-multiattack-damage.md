# Multiattack Damage Composition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose explicit multiple-target Multiattack attacks with the existing
Damage resistance and consequence pipeline while consuming one action.

**Architecture:** Add a focused Damage adapter. It delegates the attack phase
to `executePowerMultiattack`, then calls the existing pure Damage resistance
resolver for each hit, threading encounter/session/events in target order.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-damage-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source: Chapter
  6, printed p. 195 / PDF physical p. 196.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve ordinary Damage and generic Multiattack behavior.
- Apply TDD: each new behavior has a failing test before production code.
- Require per-target resistance data; do not infer target characters or geometry.

---

### Task 1: Damage composition contract

**Files:**

- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-damage.ts`
- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover a miss and hit in one volley, one action, per-target resistance, and
  chained Damage consequences.

- [x] **Step 2: Run focused tests to verify RED**

  Run the new test file and the power-use barrel test. Expected: the adapter
  and export do not exist.

- [x] **Step 3: Implement the adapter**

  Preflight target resistance lists and Damage composition, delegate attacks,
  and resolve each hit with the existing resistance resolver.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm misses, hits, resistance values, consequences, event ordering, and
  one action.

- [x] **Step 5: Commit and push**

  `feat(powers): compose multiattack damage`

---

### Task 2: Boundary coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts`

- [x] **Step 1: Add validation tests**

  Cover missing per-target resistance lists, Secondary Effect boundary,
  Impervious target behavior, and no action/roller on preflight failures.

- [x] **Step 2: Run focused tests to verify GREEN**

  Confirm all boundary failures happen before rolling or state mutation.

- [x] **Step 3: Commit and push**

  `test(powers): cover multiattack damage boundaries`

---

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-multiattack-damage-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-damage.md`
- Add: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack Damage.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack Multiple Targets.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check, and build.

- [x] **Step 2: Update Obsidian**

  Record the source, per-target boundary, exact validation, commits, and
  remaining multi-target specialized effects.

- [x] **Step 3: Close and publish docs**

  Mark completed steps, commit with `docs(powers): close multiattack damage
ledger`, and push `origin/release/general`.

## Published result

- Focused suite: 30 tests across the adapter and public barrel.
- Full suite: 152 files and 1,169 tests passed.
- `npm run type`, lint, Prettier, `git -c core.whitespace=cr-at-eol diff
--check`, and `npm run build` passed. Lint retains four pre-existing
  warnings; build retains the non-blocking Edge Runtime warning.
- Commit: `14070f2`, published on `origin/release/general`.
- Next slice: compose multiple-target Weaken with the same explicit-target and
  one-action boundary.
