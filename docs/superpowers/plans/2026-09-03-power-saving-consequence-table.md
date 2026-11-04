# Uso de poder com tabela de consequências — Implementation Plan

> Executar em TDD, compondo resolução, seleção e aplicação já existentes.

**Objetivo:** fechar o primeiro circuito de `PowerUse` orientado por grau sem embutir um catálogo incompleto.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-consequence-table-design.md`

## Task 1: integração de domínio

**Criar/modificar:**

- `src/modules/power-uses/domain/execute-power-saving-table.ts`
- `src/modules/power-uses/domain/execute-power-saving-table.test.ts`
- `src/modules/combat-consequences/domain/select-saving-throw-consequences.ts`

**TDD:** cobrir falha com seleção/aplicação ordenada, resistência, threshold não alcançado, tabela estruturalmente inválida, erro de item posterior e imutabilidade; confirmar RED; compor os três módulos sem duplicar regra.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`
- `src/modules/combat-consequences/index.ts`

Expor a execução de tabela e o validador estrutural necessário para bloquear entrada inválida antes da rolagem.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- tabela explícita dirige consequências de um uso de poder;
- uma única ação/rolagem é feita;
- no-op e erros preservam entradas;
- APIs anteriores permanecem compatíveis;
- gates completos passam.
