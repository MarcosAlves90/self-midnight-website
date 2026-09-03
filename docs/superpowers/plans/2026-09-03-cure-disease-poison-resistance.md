# Cure Disease/Poison Resistance Integration Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply and consume Cure's disease/poison bonus in Damage Resistance saves.

**Architecture:** Reuse `consumeTemporaryModifiersForCheck` at the existing
Damage Resistance boundary, feed its immutable state into the consequence
transition, and return the complete event sequence.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-resistance-design.md`

## Constraints

- Keep miss short-circuit behavior: no resistance save and no consumption.
- Preserve existing damage-resistance penalties and consequence ordering.
- Do not mutate session, encounter, request or power inputs.
- Do not change the legacy `executePowerSavingThrow` API.

### Task 1: Define the regression contract

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`

- [x] Add a disease/poison power fixture and verify the Cure bonus enters the
  Resistance modifiers.
- [x] Verify the one-use bonus is removed from the returned session and its
  removal event is exposed.
- [x] Verify an incompatible descriptor does not consume the bonus.

### Task 2: Integrate the session-aware Resistance transition

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`

- [x] Replace source-only collection with descriptor-aware consumption.
- [x] Apply consequences from the post-consumption session.
- [x] Return consumption, consequence and Moribundo events in order.

### Task 3: Verify and publish

**Files:**

- Create: `.superpowers/sdd/2026-09-03-cure-disease-poison-resistance/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

- [x] Run focused and full verification gates.
- [ ] Record evidence and commit functional code.
- [ ] Publish the ledger and push `release/general`.
