# Execução de salvamento no encontro — Implementation Plan

> Executar em TDD e extrair o consumo de ação compartilhado com o ataque.

**Objetivo:** executar um salvamento válido como ação do participante ativo.

**Spec:** `docs/superpowers/specs/2026-09-03-saving-throw-action-execution-design.md`

## Task 1: consumo compartilhado e orquestrador

**Criar:**

- `src/modules/combat-actions/domain/consume-encounter-action.ts`
- `src/modules/combat-actions/domain/execute-saving-throw.ts`
- `src/modules/combat-actions/domain/execute-saving-throw.test.ts`

**Modificar:**

- `src/modules/combat-actions/domain/execute-attack.ts`

**TDD:** cobrir falha/sucesso, ação explícita, participante ativo, saldo, request inválido, roller único e imutabilidade; confirmar RED; extrair helper compartilhado e implementar; confirmar GREEN e typecheck.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-actions/index.ts`
- `src/modules/combat-actions/index.test.ts`

Expor `executeSavingThrow` e seus contratos; manter o helper de consumo interno.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- salvamentos consomem a mesma regra de ação dos ataques;
- a rolagem ocorre uma vez e errors não alteram o encontro;
- a API não acopla `SessionState` nem `Power`.
