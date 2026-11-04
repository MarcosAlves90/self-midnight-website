# Cure Dispatch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Route public Cure uses to automatic stabilization when the selected power and target qualify, while preserving the rolled Cure path everywhere else.

**Architecture:** Keep `executePowerCure` and `executePowerCureStabilize` focused on their own contracts. Add a thin dispatcher that reads session state and delegates; do not merge automatic and rolled result shapes.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-dispatch-design.md`

## Global constraints

- Never invoke or synthesize a roller on the automatic stabilization path.
- Preserve the current generic Cure behavior for non-Moribundo targets and other Cure extras.
- Keep validation and event application in the existing domain operations.
- Do not add targeting, authorization, persistence, history, or UI policy.

### Task 1: Define dispatch behavior with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-use.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write the failing tests**

Cover automatic selection, no roller invocation, explicit result kind, ordinary Cure fallback, non-Moribundo fallback, and input immutability.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-use.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because the dispatcher and public export do not exist.

### Task 2: Implement the thin dispatcher

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-use.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Expose the existing modifier predicate**

Reuse the dedicated operation's effect-aware `estabilizar` predicate instead of duplicating modifier semantics.

- [x] **Step 2: Delegate based on persisted target state**

Select automatic stabilization only for a current Moribundo target with the selected extra; delegate all other requests to generic Cure.

- [x] **Step 3: Run focused tests to verify GREEN**

Run the focused command from Task 1 and confirm all tests pass.

### Task 3: Verify, document, and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-dispatch/progress.md`

- [x] **Step 1: Run the full verification gate**

Run `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the public routing contract, automatic/rolled discriminant, tests, commits, and remaining targeting/infrastructure gaps.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses docs/superpowers/specs/2026-09-03-cure-dispatch-design.md docs/superpowers/plans/2026-09-03-cure-dispatch.md
git commit -m "feat(power-uses): route cure stabilization"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-cure-dispatch/progress.md
git commit -m "docs: publish cure dispatch ledger"
git push origin release/general
```
