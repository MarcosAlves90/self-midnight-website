# Cure Once-Per-Turn Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enforce one Cure use per participant turn across all Cure operation variants.

**Architecture:** Store only the last Cure turn key per participant in `EncounterState`; record it through an explicit encounter event after action consumption. Reuse the same guard in rolled and automatic Cure operations.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-once-per-turn-design.md`

## Global constraints

- Do not infer turn identity from wall-clock time.
- Do not consume an action or mutate session state for a rejected second Cure.
- Preserve compatibility for encounter states created before the optional ledger.
- Keep generic Cure and automatic stabilization behavior otherwise unchanged.

### Task 1: Define one-use behavior with failing tests

**Files:**

- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write the failing tests**

Cover event recording, rejection of a second use with another action type, failed-roll reservation, permission after the next turn, automatic Estabilizar sharing the same ledger, and input immutability.

- [x] **Step 2: Run focused tests to verify RED**

Run the affected encounter and Cure test files. Expected: FAIL because the encounter ledger and guard do not exist.

### Task 2: Implement the shared encounter ledger

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`

- [x] **Step 1: Add the optional turn-key ledger and event**

Validate the active participant and current turn key; reject duplicate Cure records before action consumption.

- [x] **Step 2: Integrate both Cure paths**

Guard and record the use around the existing action consumption, leaving session events and resolution behavior unchanged.

- [x] **Step 3: Run focused tests to verify GREEN**

Run the affected encounter and Cure test files and confirm all pass.

### Task 3: Verify, document, and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-once-per-turn/progress.md`

- [x] **Step 1: Run the full verification gate**

Run `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the book limit, turn-key ledger, rollback boundary, tests, commits, and remaining action/targeting gaps.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/encounter-state src/modules/power-uses docs/superpowers/specs/2026-09-03-cure-once-per-turn-design.md docs/superpowers/plans/2026-09-03-cure-once-per-turn.md
git commit -m "feat(encounter): limit cure to once per turn"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-cure-once-per-turn/progress.md
git commit -m "docs: publish cure action ledger"
git push origin release/general
```
