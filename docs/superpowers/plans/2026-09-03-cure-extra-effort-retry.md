# Cure Extra-Effort Retry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow a failed Cure to be attempted once more in the same turn by spending Extra Effort.

**Architecture:** Keep the normal Cure executor unchanged for ordinary calls. Add a dedicated retry boundary that validates the failed result, consumes a `cure-retry` session event, and delegates to the same Cure resolution with a retry-only action consumer.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-extra-effort-retry-design.md`

## Global constraints

- Do not infer elapsed minutes from wall-clock time.
- Do not allow callers to bypass the normal once-per-turn guard.
- Do not return a state where Esforço Extra is consumed but the retry action failed.
- Preserve ordinary Cure, Ressurreição, Estabilizar, and legacy request behavior.

### Task 1: Define retry contract with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-extra-effort-retry.test.ts`
- Modify: `src/modules/extra-effort-uses/domain/types.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [ ] **Step 1: Write failing tests**

Cover successful retry, failed retry still consuming Esforço Extra, duplicate
retry rejection, absent/foreign failure rejection, action preservation, and
input immutability.

- [ ] **Step 2: Run focused tests to verify RED**

Expected: FAIL because the retry operation and `cure-retry` benefit do not yet
exist.

### Task 2: Implement the explicit retry path

**Files:**

- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/combat-actions/index.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`

- [ ] **Step 1: Add retry action consumer and benefit**

Require the existing Cure marker for the current turn, then consume only the
new action; add `cure-retry` to the validated Extra Effort benefits.

- [ ] **Step 2: Add `executePowerCureRetry`**

Validate the failed result and request identity, consume Esforço Extra, and
delegate resolution through the existing executor internals.

- [ ] **Step 3: Run focused tests to verify GREEN**

Run the retry, Cure, encounter, session, and barrel tests.

### Task 3: Verify, document, and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-extra-effort-retry/progress.md`

- [ ] **Step 1: Run the full verification gate**
- [ ] **Step 2: Update Obsidian and SDD ledger**
- [ ] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): allow Cure retry with extra effort"
```

- [ ] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish Cure retry ledger"
git push origin release/general
```
