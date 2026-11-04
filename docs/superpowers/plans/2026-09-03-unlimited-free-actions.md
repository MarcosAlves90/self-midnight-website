# Ações livres ilimitadas — Implementation Plan

> Executar em TDD, alterando apenas a semântica do consumo livre dentro do encontro.

**Objetivo:** permitir múltiplas ações livres no turno ativo sem quebrar o formato `ActionBudget`.

**Spec:** `docs/superpowers/specs/2026-09-03-unlimited-free-actions-design.md`

## Task 1: regressão no estado

**Modificar:**

- `src/modules/encounter-state/domain/encounter-state.test.ts`
- testes de executores que exercitam `actionType: "free"`

**TDD:** fazer o comportamento atual falhar, cobrindo repetição, `changed: false`, validações e preservação de standard/move.

## Task 2: implementação compatível

**Modificar:**

- `src/modules/encounter-state/domain/encounter-state.ts`

Manter o shape persistido e tornar o evento livre idempotente no estado material.

## Task 3: documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- duas ou mais ações livres válidas no mesmo turno passam;
- `free` permanece compatível e não bloqueia a repetição;
- ações padrão/movimento e validações existentes não mudam;
- `origin/main` permanece intocada.
