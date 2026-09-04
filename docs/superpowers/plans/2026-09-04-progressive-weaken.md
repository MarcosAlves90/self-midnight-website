# Progressive Weaken — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]` / `- [x]`) syntax for tracking.

**Goal:** implementar a manutenção de `Progressive Weaken` no fim do turno do
alvo, preservando a recuperação posterior.

**Architecture:** `WeakenedTrait.progressive` marca o efeito ativo; o executor
especializado faz a resistência e `advanceEncounterTurn` encaminha uma agenda
explícita, sem consumo de ação.

**Tech Stack:** TypeScript, Vitest e reducers imutáveis de sessão/encontro.

**Spec:** `docs/superpowers/specs/2026-09-04-progressive-weaken-design.md`

## Global Constraints

- Fonte normativa: PDF em inglês, Cap. 6, p. 186.
- Não inferir traços, alvos ou horários.
- Não esconder agenda global nem misturar manutenção com ação de combate.
- Estados legados sem `progressive` continuam com recuperação normal.

### Task 1: Ledger e manutenção

**Files:**
- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/index.ts`
- Test: `src/modules/session-state/domain/session-state.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

- [x] Write failing tests first.
- [x] Implement the active marker and specialized resistance operation.
- [x] Run focused GREEN tests.

### Task 2: Schedule at turn end

**Files:**
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

- [x] Add explicit progressive Weaken schedule and result list.
- [x] Validate schedule keys before advancing the encounter.
- [x] Prove no action is consumed and the target's end-of-turn window is used.

### Task 3: Gates and publication

- [x] Run full tests, typecheck, lint, Prettier, build and diff check.
- [x] Update Obsidian source, task and gap ledgers.
- [x] Commit implementation and ledger separately, then push `release/general`.

Validation evidence: 144 test files and 1055 tests passed; typecheck, build,
Prettier and `git diff --check` passed. Lint has no errors and retains four
pre-existing warnings outside this slice.

Implementation commit `4b6452b` is published to `origin/release/general`;
the Obsidian note and task ledger record the same publication.
