# Múltiplas consequências de ataque — Implementation Plan

> Executar em TDD, extraindo o wrapper singular sobre o caminho plural.

**Objetivo:** permitir compor eventos explícitos em acertos de ataque.

**Spec:** `docs/superpowers/specs/2026-09-03-attack-consequences-design.md`

## Task 1: composição de consequências

**Criar/modificar:**

- `src/modules/combat-consequences/domain/apply-attack-consequences.ts`
- `src/modules/combat-consequences/domain/apply-attack-consequences.test.ts`
- `src/modules/combat-consequences/domain/apply-attack-consequence.ts`

**TDD:** cobrir dano + condição ordenados, miss, lista vazia, erro posterior, resolução inválida e imutabilidade; confirmar RED; implementar sobre `applyCombatConsequence`.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor função e resultado plural sem remover o contrato singular.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- acertos aceitam múltiplas consequências em ordem;
- miss não altera sessão;
- singular continua passando;
- aplicação não duplica regras;
- gates completos passam.
