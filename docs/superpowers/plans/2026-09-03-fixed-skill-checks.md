# Testes fixos de perícia — Implementation Plan

> Executar em TDD, adicionando escolher 1 e escolher 20 ao adaptador de perícias.

**Objetivo:** fechar as regras determinísticas restantes de testes sem rolagem.

**Spec:** `docs/superpowers/specs/2026-09-03-fixed-skill-checks-design.md`

## Task 1: operações de domínio

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-skill.ts`
- `src/modules/skill-resolution/domain/resolve-skill.test.ts`

**TDD:** cobrir eligibilidade de escolher 1, d20 efetivo 1/20, modos,
rejeição antes do cálculo e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor as duas operações sem quebrar rotina ou rolagem normal.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- escolher 1 exige e respeita CD−1;
- escolher 20 calcula com d20 20;
- nenhuma operação usa aleatoriedade;
- decisões narrativas não são inferidas pelo motor;
- gates completos passam.
