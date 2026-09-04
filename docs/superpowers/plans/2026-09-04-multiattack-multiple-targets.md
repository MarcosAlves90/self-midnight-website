# Multiattack Multiple-Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve Multiattack against an explicit list of multiple targets with
one attack check per target, one total-target penalty, and one standard action.

**Architecture:** Add a focused power-use operation. It reuses the existing
attack validation/consumption for the first target and the pure combat resolver
for remaining targets after all target inputs have been preflighted. It returns
attack outcomes only; specialized effect pipelines remain separate.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-multiple-targets-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source: Chapter
  6, printed p. 195 / PDF physical p. 196.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve current single-target and ordinary attack behavior.
- Apply TDD: each new behavior has a failing test before production code.
- Require the caller to provide targets; do not infer geometry or eligibility.

---

### Task 1: Multiple-target contract and action semantics

**Files:**

- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack.ts`
- Add: `src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

  Cover two targets, the `-2` penalty, one standard-action consumption, a
  missed target not canceling later checks, and public export.

- [x] **Step 2: Run focused tests to verify RED**

  Run the new test file and the power-use barrel test. Expected: the module and
  export do not exist.

- [x] **Step 3: Add preflight and minimal execution**

  Require `multiataque`, at least two unique explicit targets, standard action,
  and valid defenses. Preflight every target, consume one action, then resolve
  each attack with the same `-targetCount` modifier.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm action and penalty invariants, including a miss followed by a hit.

- [x] **Step 5: Commit and push**

  `feat(combat): resolve multiattack multiple targets`

---

### Task 2: Boundary and regression coverage

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts`

- [x] **Step 1: Add validation and compatibility tests**

  Cover duplicate/empty targets, invalid defenses, fewer than two targets,
  invalid action type, missing Multiattack, Homing/covering boundaries, and
  action/roller immutability on preflight failures.

- [x] **Step 2: Run focused tests to verify GREEN**

  Keep all failures before rolling and preserve ordinary attack behavior.

- [x] **Step 3: Commit and push**

  `test(combat): cover multiattack target boundaries`

---

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-multiattack-multiple-targets-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-multiple-targets.md`
- Add: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack Multiple Targets.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check, and build.

- [x] **Step 2: Update Obsidian**

  Record the source, explicit-target boundary, exact validation, commits, and
  remaining specialized multiple-target effects.

- [x] **Step 3: Close and publish docs**

Mark completed steps, commit with `docs(combat): close multiattack target
ledger`, and push `origin/release/general`.

## Published result

- Full gate: 151 files and 1,162 tests passed; type, lint, Prettier, diff check, and build passed.
- Commit: `8995bba`; the documentation closure will be published to `origin/release/general` after this plan is updated.
- Obsidian was updated with the explicit-target boundary and remaining specialized multiple-target effects.
