# Affects Only Objects — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]` / `- [x]`) syntax for tracking.

**Goal:** suportar a variante `Affects Only Objects` para Cura e Weaken.

**Architecture:** estender o catálogo e a guarda compartilhada de alvo de
objetos, mantendo `SessionState` como fonte explícita do tipo do participante.

**Tech Stack:** TypeScript, Vitest, catálogo puro e executores de domínio.

**Spec:** `docs/superpowers/specs/2026-09-04-affects-only-objects-design.md`

## Global Constraints

- Fonte normativa: PDF em inglês, Cap. 6, pp. 186 e 258.
- Modificador tem custo `0` e aplica-se a `cura` e `enfraquecer`.
- A pré-condição falha antes de roller, ação ou mutação.
- Não inferir objetos nem criar atributos de objeto.

### Task 1: Catálogo e comportamento

**Files:**
- Modify: `src/lib/powers/modifiers.ts`
- Modify: `src/lib/powers/modifiers.test.ts`
- Modify: `src/modules/power-uses/domain/power-object-target.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize-area.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

- [x] Write failing tests first.
- [x] Run RED and record the five failures.
- [x] Add the zero-cost catalog entry.
- [x] Extend the shared guard for object-only authorization and living-target rejection.
- [x] Run focused GREEN tests.

### Task 2: Gates and publication

- [ ] Run full tests, typecheck, lint, Prettier, build and diff check.
- [ ] Update the Obsidian research, task ledger and gap notes.
- [x] Commit implementation and ledger separately, then push `release/general`.

Implementation commit `f3b8fa6` is published to `origin/release/general`.
