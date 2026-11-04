# Nova tentativa de teste — Implementation Plan

> Executar em TDD, separando a operação mecânica do gasto do recurso de sessão.

**Objetivo:** repetir qualquer `ResolutionResult` com uma nova rolagem, preservando contexto e auditoria.

**Spec:** `docs/superpowers/specs/2026-09-03-reroll-check-design.md`

## Task 1: contrato e resolvedor

**Modificar/criar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/reroll-check.ts`
- `src/modules/check-resolution/domain/reroll-check.test.ts`

**TDD:** cobrir contexto preservado, uma chamada ao roller, ataques, entrada inválida, d20 inválido e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/index.test.ts`

Expor a função e os tipos somente pelo barrel público.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- uma nova tentativa usa o mesmo contexto e uma nova rolagem;
- o resultado anterior permanece acessível;
- a operação é pura, determinística com roller injetado e sem aleatoriedade antes da validação;
- nenhum ponto heroico é gasto nesta fatia;
- gates completos passam e `origin/main` permanece inalterada.
