# Uso de poder de salvamento — Implementation Plan

> Executar em TDD, compartilhando a validação de `Power` com o uso de ataque.

**Objetivo:** executar um salvamento originado por um efeito de `Power` sem duplicar combate ou orçamento.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-throw-use-design.md`

## Task 1: uso puro e validação compartilhada

**Criar:**

- `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`
- `src/modules/power-uses/domain/power-use-validation.ts`

**Modificar:**

- `src/modules/power-uses/domain/execute-power-attack.ts`

**TDD:** cobrir efeito existente, salvamento/ação explícitos, efeito ausente, resolução única e imutabilidade; confirmar RED; extrair validação compartilhada e implementar; confirmar GREEN e typecheck.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor `executePowerSavingThrow` e os contratos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um efeito de poder pode originar um salvamento executável;
- a validação de vínculo de efeito é uma única fonte;
- consequência e fórmula de poder permanecem fora do adaptador.
