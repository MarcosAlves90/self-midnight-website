# Cure Stabilize Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `estabilizar` catalog modifier and an explicit no-roll operation for stabilizing Moribundo.

**Architecture:** Use a dedicated `power-uses` operation so automatic success remains distinguishable from a rolled `ResolutionResult`. Keep the generic Cure executor unchanged and let a future scene orchestrator choose the operation.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-stabilize-design.md`

## Global Constraints

- Never synthesize a d20 result for an automatic success.
- Preserve generic Cure, Energizante, and Ressurreição behavior.
- Consume one declared action and remove only Moribundo.
- Do not mutate inputs or add UI/orchestration policy.

### Task 1: Define automatic stabilization through failing tests

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`
- Modify: `src/lib/powers/modifiers.ts`

- [x] **Step 1: Write failing tests**

Cover catalog availability, missing extra/effect, missing Moribundo, successful no-roll stabilization, preservation of other conditions, action consumption, immutability, and public barrel behavior.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because the modifier and automatic operation do not exist.

### Task 2: Implement the no-roll stabilization operation

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/lib/powers/modifiers.ts`

- [x] **Step 1: Validate effect, modifier, participants, and target**

Require a `cura` effect with selected `estabilizar`, both session participants, and a Moribundo target before consuming the action.

- [x] **Step 2: Consume action and remove Moribundo**

Use `consumeEncounterAction` and one `remove-condition` event; return an automatic `stabilized` status without a resolution or roller.

- [x] **Step 3: Run focused tests to verify GREEN**

Run the focused command from Task 1 and confirm all tests pass.

### Task 3: Verify, document, and publish

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-stabilize/progress.md`

- [x] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the source rule, catalog addition, no-roll contract, action/condition boundary, test counts, commit hashes, and remaining orchestration/UI gaps.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses src/lib/powers/modifiers.ts docs/superpowers/specs/2026-09-03-cure-stabilize-design.md docs/superpowers/plans/2026-09-03-cure-stabilize.md
git commit -m "feat(power-uses): add automatic cure stabilization"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-cure-stabilize/progress.md
git add docs/superpowers/plans/2026-09-03-cure-stabilize.md docs/superpowers/specs/2026-09-03-cure-stabilize-design.md
git commit -m "docs: publish cure stabilization ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.
