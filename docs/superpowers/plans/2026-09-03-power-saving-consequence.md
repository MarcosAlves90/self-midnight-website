# Poder de salvamento com consequência — Implementation Plan

> Executar em TDD, compondo as APIs já entregues e preservando transições puras.

**Objetivo:** fechar o fluxo vertical de poder de salvamento até `SessionState`.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-consequence-design.md`

## Task 1: composição pura

**Criar:**

- `src/modules/power-uses/domain/execute-power-saving-consequence.ts`
- `src/modules/power-uses/domain/execute-power-saving-consequence.test.ts`

**TDD:** cobrir falha com dano/condição, resistência sem consequência, ação consumida, alvo, erro de consequência sem transição parcial e imutabilidade; confirmar RED; implementar composição de `executePowerSavingThrow` + `applySavingThrowConsequence`; confirmar GREEN e typecheck.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor a composição e os contratos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um poder de salvamento pode alterar encontro e sessão em uma composição pura;
- resistência não altera a sessão, mas a ação já executada continua no encontro;
- nenhum catálogo/fórmula implícita é introduzido.
