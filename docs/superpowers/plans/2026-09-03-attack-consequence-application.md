# Consequência explícita de ataque — Implementation Plan

> Executar em TDD, extraindo o núcleo compartilhado sem alterar a semântica existente.

**Objetivo:** aplicar consequências declaradas em acertos e manter miss/resolução separados.

**Spec:** `docs/superpowers/specs/2026-09-03-attack-consequence-application-design.md`

## Task 1: núcleo compartilhado e aplicação

**Criar/modificar:**

- `src/modules/combat-consequences/domain/apply-combat-consequence.ts`
- `src/modules/combat-consequences/domain/apply-attack-consequence.ts`
- `src/modules/combat-consequences/domain/apply-attack-consequence.test.ts`
- `src/modules/combat-consequences/domain/apply-saving-throw-consequence.ts`
- `src/modules/combat-consequences/domain/types.ts`

**TDD:** cobrir hit/miss, cada tipo de consequência, alvo inválido, quantidade inválida, resolução inválida e imutabilidade; confirmar RED; extrair validação/evento compartilhado e preservar a regressão de salvamento.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor `applyAttackConsequence` e os tipos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- acerto aplica evento explícito e miss não altera sessão;
- salvamentos continuam passando;
- validação/evento não são duplicados;
- APIs e gates passam.
