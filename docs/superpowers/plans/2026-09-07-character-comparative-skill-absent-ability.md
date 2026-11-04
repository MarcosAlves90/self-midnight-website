# Character Comparative Skill Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Expor um outcome de comparative skill que represente Absent Ability
sem fabricar rank ou tie-break e preserve o resolver legado.

**Source:** `docs/superpowers/specs/2026-09-07-character-comparative-skill-absent-ability-design.md`

## Task 1: TDD e contrato

**Files:**

- Modify: `src/modules/skill-resolution/domain/types.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-comparative.test.ts`

- [x] **Step 1: RED**

Adicionar primeiro ausente, segundo ausente, ambos ausentes e caminho elegível;
verificar winner, failures, não-rolagem, tie-break e imutabilidade.

- [x] **Step 2: Declarar união discriminada**

Adicionar tipos de falha por lado e `CharacterComparativeSkillCheckOutcome`.

## Task 2: Wrapper e API

**Files:**

- Modify: `src/modules/skill-resolution/domain/resolve-character-comparative.ts`
- Modify: `src/modules/skill-resolution/index.ts`
- Test: `src/modules/skill-resolution/index.test.ts`

- [x] **Step 1: Preflight compartilhado**

Usar o helper canônico de Absent Ability antes do resolver comparativo.

- [x] **Step 2: GREEN focado**

Delegar somente quando ambos os lados forem elegíveis.

- [x] **Step 3: Exportar pelo barrel**

Preservar todos os exports existentes.

## Task 3: Gates e publicação

- [x] **Step 1:** executar regressão, suíte, typecheck, lint, Prettier, build e
      diff check.
- [x] **Step 2:** atualizar Obsidian, README e hashes.
- [x] **Step 3:** commit/push em `origin/release/general`; verificar
      `origin/main` inalterada.

## Evidência de execução — 2026-09-07

- RED: foco comparative + barrel `19 passed / 5 failed`, pela API nova ausente.
- GREEN: foco comparative + barrel `24 passed`.
- Regressão `skill-resolution` + `session-state`: `535 passed`.
- Suíte integral: `206` arquivos e `2.086` testes aprovados.
- Gates: `npm run type`, `npm run lint`, Prettier, `git diff --check` e
  `npm run build` aprovados; lint manteve quatro warnings preexistentes.
- Decisão: a aplicação de Absent Ability ao Comparison Check é inferência
  reversível, explicitamente separada do resolver legado e documentada no
  Obsidian.
