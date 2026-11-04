# Weaken contra Objetos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]` / `- [x]`) syntax for tracking.

**Goal:** exigir `afeta-objetos` quando `Weaken` tiver como alvo um objeto
registrado, preservando o ledger existente e os participantes legados.

**Architecture:** compartilhar o módulo de alvo de objetos entre Cura e
Weaken. A validação ocorre no início do executor de Weaken, antes do ataque e
de qualquer mutação.

**Tech Stack:** TypeScript, Vitest e módulos de domínio puros.

**Spec:** `docs/superpowers/specs/2026-09-04-weaken-affects-objects-design.md`

## Global Constraints

- Fonte normativa: PDF em inglês, Cap. 6, p. 186.
- Não inferir objeto por texto, ID, label ou descritor.
- Não criar modelo de Toughness ou inventário de traços de objeto.
- Falhas de pré-condição não consomem ação nem rolam dados.

### Task 1: Regressão e guarda compartilhada

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize-area.ts`
- Add: `src/modules/power-uses/domain/power-object-target.ts`
- Delete: `src/modules/power-uses/domain/power-cure-target.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

- [x] Write the failing object-target test.
- [x] Run the focused test and observe the bypass.
- [x] Move the generic object-target guard to a shared module.
- [x] Require `afeta-objetos` before executing Weaken.
- [x] Run the focused test suite.

### Task 2: Gates and ledger

- [x] Run focused tests, full tests, typecheck, lint, Prettier, build and diff
  check.
- [x] Record source, evidence and limits in the Obsidian vault.
- [x] Commit and push the implementation; record the ledger publication.

Validation evidence: 67 focused regression tests passed, followed by 144 test
files and 1044 tests. Typecheck, build, Prettier and `git diff --check` passed;
lint has no errors and retains four pre-existing warnings outside this slice.

Implementation commit `fd8e272` is published to `origin/release/general`; the
Obsidian note and task ledger record the same publication.
