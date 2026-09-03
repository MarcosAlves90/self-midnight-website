# Cure At-Distance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the explicit attack-to-touch step for ranged Cure without consuming two encounter actions.

**Architecture:** Add a dedicated composition boundary over the existing attack resolver and Cure executor. Resolve touch first, then consume one Cure action only on the hit/automatic path; consume and record the Cure action on a miss without rolling Cure.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-at-distance-design.md`

## Global constraints

- Do not infer geometry, cooperation, immobility, defense, or line of effect.
- Do not consume an attack action and a Cure action for one use.
- Preserve single-target, Area, retry, and automatic stabilization contracts.
- Keep unsupported combinations explicit instead of silently applying partial semantics.

### Task 1: Define touch composition with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [ ] **Step 1: Write failing tests**

Cover range validation, attack hit/miss, automatic touch, one action, no Cure
roll on miss, once-per-turn guard, and public barrel exposure.

- [ ] **Step 2: Run focused tests to verify RED**

Expected: FAIL because the at-distance operation and contract do not exist.

### Task 2: Implement the composed use

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`

- [ ] **Step 1: Add explicit touch request/result types**
- [ ] **Step 2: Compose attack resolution and Cure action consumption**
- [ ] **Step 3: Run focused tests to verify GREEN**

### Task 3: Verify, document, and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-at-distance/progress.md`

- [ ] **Step 1: Run the full verification gate**
- [ ] **Step 2: Update Obsidian and SDD ledger**
- [ ] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): support ranged Cure touch"
```

- [ ] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish ranged Cure ledger"
git push origin release/general
```
