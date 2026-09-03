# Resultados naturais de d20 — Implementation Plan

> Executar em TDD, alterando apenas a resolução pura e seus consumidores já existentes.

**Objetivo:** fechar o gap de resultados naturais no núcleo compartilhado.

**Spec:** `docs/superpowers/specs/2026-09-03-natural-results-design.md`

## Task 1: regra no núcleo

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir 20 natural em teste com falha pequena, 20 natural em falha grande, 20/1 em ataque, 1 em perícia/salvamento e explicações especiais.

## Task 2: contrato público/regressão

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/application/roll-check.test.ts`
- `src/modules/combat-resolution/domain/resolve-combat.test.ts`

Expor o tipo, confirmar a propagação no roller e manter adaptadores de combate compatíveis.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- natural 20/1 seguem a regra normativa por tipo de teste;
- resultado natural é auditável e não aplica consequências implícitas;
- ataques usam hit/miss automático nos extremos;
- testes anteriores permanecem compatíveis;
- gates completos passam.
