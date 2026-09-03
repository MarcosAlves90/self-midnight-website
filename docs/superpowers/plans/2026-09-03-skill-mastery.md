# Skill Mastery — Implementation Plan

> Executar em TDD, separando autorização de rotina do cálculo compartilhado.

**Objetivo:** fechar a política mínima de Skill Mastery sem acoplar o motor à
persistência de vantagens.

**Spec:** `docs/superpowers/specs/2026-09-03-skill-mastery-design.md`

## Task 1: política e resolução

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-skill.ts`
- `src/modules/skill-resolution/domain/resolve-skill.test.ts`

**TDD:** cobrir perícia dominada, perícia ausente, d20 fixo, modo,
aleatoriedade e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor política, operação e tipos sem quebrar rotina normal.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- Skill Mastery autoriza rotina apenas para IDs explicitamente dominadas;
- resultado é determinístico e identificável;
- formato de vantagem/UI permanece responsabilidade de outra camada;
- gates completos passam.
