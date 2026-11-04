# Cure Energizing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Support the `energizante` Cure extra for Fatigado and Exausto with explicit backlash semantics.

**Architecture:** Extend the existing pure Cure orchestration. The power modifier id controls capability, `applySessionEvent` remains the only state transition mechanism, and target recovery is separated from the actor backlash so `healed` stays a stable domain count.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-energizing-design.md`

## Global Constraints

- Preserve damage-only Cure behavior and existing callers.
- Do not treat the extra as a hidden global capability.
- Do not mutate power, request, encounter, session, or condition payloads.
- Consume one Cure action and one check only.

### Task 1: Define Energizante through failing tests

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

Cover rejection without the extra, one-degree Fatigado recovery, two-degree Exausto recovery, damage-first ordering, actor backlash, self-fatigue protection, failed checks, and public barrel behavior.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because Energizante is not interpreted and the fatigue recovery contract does not exist.

### Task 2: Implement Energizante

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Detect the selected extra and recoverable candidates**

Identify `energizante` on the requested Cure effect, include fatigue in recoverability only when selected, and preserve the current damage ordering.

- [x] **Step 2: Apply target recovery and backlash atomically**

Remove affordable fatigue conditions through session events, apply copied fatigue conditions to another actor with unique ids, and count only target recoveries in `healed`.

- [x] **Step 3: Preserve validation and failure behavior**

Keep action consumption on failed checks, reject self-fatigue recovery, and leave no state changes when the roll fails or no candidate is affordable.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the focused command from Task 1 and confirm all tests pass.

### Task 3: Verify, document, and publish

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-energizing/progress.md`

- [x] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the source semantics, modifier detection, degree costs, backlash, self-fatigue boundary, test counts, commit hashes, and remaining Cure extras.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses docs/superpowers/specs/2026-09-03-cure-energizing-design.md docs/superpowers/plans/2026-09-03-cure-energizing.md
git commit -m "feat(power-uses): support energizing cure"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-cure-energizing/progress.md
git add docs/superpowers/plans/2026-09-03-cure-energizing.md docs/superpowers/specs/2026-09-03-cure-energizing-design.md
git commit -m "docs: publish energizing cure ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.

## Completion evidence

- Full gate passed on 2026-09-03: `npm test` (108 files/704 tests), `npm run type`, `npm run lint` (0 errors/4 pre-existing warnings), Prettier check, `npm run build`, and `git diff --check`.
- Obsidian coverage, gap, backlog, and diary notes were updated with Energizante's degree costs, backlash, and self-fatigue boundary.
- SDD ledger: `.superpowers/sdd/2026-09-03-cure-energizing/progress.md`.
- Functional commit: `a921fcb`.
- Documentation commit: `f1c7ba3`; ledger commit: `0feb945`; `origin/release/general` was verified at `0feb945` and `origin/main` remained unchanged.
