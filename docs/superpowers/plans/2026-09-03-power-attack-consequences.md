# Uso de poder de ataque com consequências — Implementation Plan

> Executar em TDD, compondo a aplicação plural de ataques sobre o adaptador existente.

**Objetivo:** conectar `Power` de ataque a consequências explícitas.

**Spec:** `docs/superpowers/specs/2026-09-03-power-attack-consequences-design.md`

## Task 1: composição operacional

**Criar:**

- `src/modules/power-uses/domain/execute-power-attack-consequence.ts`
- `src/modules/power-uses/domain/execute-power-attack-consequence.test.ts`

**TDD:** cobrir hit com eventos ordenados, miss, consequência inválida, uma rolagem/ação e imutabilidade; confirmar RED; delegar a `executePowerAttack` e `applyAttackConsequences`.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor APIs e tipos singular/plural.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- uso de poder de ataque aplica consequências explícitas em hit;
- miss não altera sessão;
- APIs anteriores seguem compatíveis;
- gates completos passam.
