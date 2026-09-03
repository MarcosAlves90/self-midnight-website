# Estágios de Aflição — Implementation Plan

> Executar em TDD, mantendo a tabela de estágios declarativa e sem fórmula implícita.

**Objetivo:** selecionar e aplicar a condição de Aflição correspondente ao grau de falha.

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-stages-design.md`

## Task 1: seleção e aplicação pura

**Criar:**

- `src/modules/combat-consequences/domain/apply-affliction-stage.ts`
- `src/modules/combat-consequences/domain/apply-affliction-stage.test.ts`

**TDD:** cobrir resistência, grau 1/2/3, limiar ausente, ordem de entrada, tabela inválida, alvo divergente e imutabilidade; confirmar RED; implementar seleção e delegação a `applySavingThrowConsequence`; confirmar GREEN e typecheck.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor a função e os tipos de estágio/resultados.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um resultado de salvamento fornece condição de estágio determinística;
- a ordem da tabela não altera a escolha;
- estágio e transição continuam separados de rank/CD e do catálogo padrão;
- falhas de validação não alteram `SessionState`.
