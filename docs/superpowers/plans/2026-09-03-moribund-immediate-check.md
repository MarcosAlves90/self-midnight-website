# Moribund Immediate Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute the immediate Fortitude check when a Dano/Resistência consequence creates Moribundo.

**Architecture:** Keep `applyDamageResistanceConsequences` deterministic and rule-focused. Extend the existing `power-uses` orchestration boundary with an explicit optional modifier list and an independent injected roller, then delegate to `executeMoribundFortitudeCheck`.

**Spec:** `docs/superpowers/specs/2026-09-03-moribund-immediate-check-design.md`

## Global Constraints

- Preserve existing four-argument callers.
- Do not invent modifiers or hide authorization/randomness in the consequence function.
- Do not run Fortitude for misses, resisted saves, or unrelated condition changes.
- Do not mutate inputs or consume an encounter action for the immediate check.

### Task 1: Define the immediate transition through failing tests

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

Cover a degree-3 Resistance failure that creates Moribundo and then runs Fortitude, omitted opt-in/no check, stabilization/death propagation, invalid optional modifier list, invalid roller, and the public barrel result.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because the optional request/result fields and immediate orchestration do not exist.

### Task 2: Implement the orchestration

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Validate optional inputs before rolling**

Require `moribundFortitudeModifiers`, when present, to be a list and require the optional Fortitude roller to be a function.

- [x] **Step 2: Detect the exact transition**

Use the consequence events to identify a newly applied target `moribundo` condition from the damage pipeline; do not infer it from any pre-existing condition.

- [x] **Step 3: Delegate and thread state**

Invoke `executeMoribundFortitudeCheck` with the explicit modifiers and roller, return its result, and preserve `null` for every path without a triggered check.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the focused command from Task 1 and confirm all tests pass.

### Task 3: Verify, document, and publish

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-moribund-immediate-check/progress.md`

- [x] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the immediate-check rule, event-based trigger, explicit dependencies, validation/no-op paths, test counts, commit hashes, and remaining round/extras/history/UI gaps.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses docs/superpowers/specs/2026-09-03-moribund-immediate-check-design.md docs/superpowers/plans/2026-09-03-moribund-immediate-check.md
git commit -m "feat(power-uses): resolve immediate moribund check"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-moribund-immediate-check/progress.md
git add docs/superpowers/plans/2026-09-03-moribund-immediate-check.md docs/superpowers/specs/2026-09-03-moribund-immediate-check-design.md
git commit -m "docs: publish immediate moribund check ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.

## Completion evidence

- Full gate passed on 2026-09-03: `npm test` (108 files/698 tests), `npm run type`, `npm run lint` (0 errors/4 pre-existing warnings), Prettier check, `npm run build`, and `git diff --check`.
- Obsidian coverage, gap, backlog, and diary notes were updated with the immediate transition, explicit dependencies, and remaining boundaries.
- SDD ledger: `.superpowers/sdd/2026-09-03-moribund-immediate-check/progress.md`.
- Functional commit: `34f6196`.
- Documentation commit: `f6b4714`; ledger commit: `1c0e9fc`; `origin/release/general` was verified at `1c0e9fc` and `origin/main` remained unchanged.
