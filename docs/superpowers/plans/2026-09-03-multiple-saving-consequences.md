# Múltiplas consequências de salvamento — Implementation Plan

> Executar em TDD, compondo o adaptador singular sem duplicar validações.

**Objetivo:** aplicar várias consequências explícitas de um salvamento em uma transição pura.

**Spec:** `docs/superpowers/specs/2026-09-03-multiple-saving-consequences-design.md`

## Task 1: composição atômica

**Criar:**

- `src/modules/combat-consequences/domain/apply-saving-throw-consequences.ts`
- `src/modules/combat-consequences/domain/apply-saving-throw-consequences.test.ts`

**TDD:** cobrir dano + condição, ordem de eventos, resistência, lista vazia, erro posterior sem estado parcial e imutabilidade; confirmar RED; implementar sobre `applySavingThrowConsequence`; confirmar GREEN e typecheck.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor a função e os tipos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- várias consequências podem ser aplicadas sem duplicar a regra singular;
- eventos preservam a ordem e o estado de entrada permanece intacto;
- uma falha não retorna estado parcialmente aplicado.
