# Multiattack Single-Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the Mutants & Masterminds Multiattack resistance DC bonus for a
single target in the existing Damage and Weaken attack pipelines.

**Architecture:** Keep the attack check unchanged. A small shared domain helper
will detect the effect-scoped modifier and map the successful attack degree to
the source bonus. Damage and Weaken pass the derived value to their primary
resistance difficulty; secondary/maintenance saves remain unchanged.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-single-target-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source: Chapter
  6, printed p. 195 / PDF physical p. 196.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve current behavior when `multiataque` is absent.
- Apply TDD: each new behavior has a failing test before production code.
- Do not add target lists, geometry, cover, or inferred targets.

---

### Task 1: Shared Multiattack bonus

**Files:**

- Add: `src/modules/power-uses/domain/multiattack-resolution.ts`
- Add: `src/modules/power-uses/domain/multiattack-resolution.test.ts`

- [x] **Step 1: Write failing helper tests**

  Cover no modifier, degree one/two/three-plus, and a modifier scoped to a
  different effect.

- [x] **Step 2: Run focused tests to verify RED**

  Run `npm test -- --run src/modules/power-uses/domain/multiattack-resolution.test.ts`.

- [x] **Step 3: Implement the smallest shared helper**

  Reuse `countModifierApplications`; return 0, 2, or 5 without changing the
  attack check.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm all helper cases pass.

- [x] **Step 5: Commit and push**

  `feat(powers): calculate multiattack resistance bonus`

---

### Task 2: Damage and Weaken integration

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/weaken-resolution.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

- [x] **Step 1: Write failing integration tests**

  Assert +2/+5 on the primary Damage and Weaken resistance DCs, no bonus at
  degree one, and no bonus when the modifier is not applicable. Assert that an
  Impervious target remains ignored before the bonus can matter.

- [x] **Step 2: Run focused tests to verify RED**

  Run the affected Damage, Weaken, and helper test files.

- [x] **Step 3: Integrate the derived bonus**

  Pass the successful attack degree into the primary resistance difficulty.
  Keep secondary Damage and Progressive Weaken saves at their existing rules.

- [x] **Step 4: Run focused tests to verify GREEN**

  Confirm existing behavior and new Multiattack cases pass.

- [x] **Step 5: Commit and push**

  `feat(powers): apply single-target multiattack bonus`

---

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-multiattack-single-target-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-single-target.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

- [x] **Step 1: Run the full gate**

  Run the full Vitest suite, type, lint, Prettier, diff check, and build.

- [x] **Step 2: Update Obsidian**

  Record the primary source, page mapping, scope boundary, exact validation,
  commits, and remaining multiple-target/geometry gaps.

- [x] **Step 3: Close and publish docs**

Mark completed steps, commit with `docs(powers): close multiattack ledger`,
and push `origin/release/general`.

## Published result

- Full gate: 150 files and 1,152 tests passed; type, lint, Prettier, diff check, and build passed.
- Commits: `93e370a`, `f472396`, and this documentation closure commit, all published to `origin/release/general`.
- Obsidian was updated with the printed/PDF page mapping, single-target rule boundary, validation, and the next multiple-target recut.
