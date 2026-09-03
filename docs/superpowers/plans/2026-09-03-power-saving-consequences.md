# Uso de poder com múltiplas consequências — Implementation Plan

> Executar em TDD, mantendo compatibilidade com a API singular.

**Objetivo:** permitir que um salvamento de poder aplique vários eventos de sessão com uma única resolução de encontro.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-consequences-design.md`

## Task 1: contrato e composição

**Modificar:**

- `src/modules/power-uses/domain/execute-power-saving-consequence.ts`
- `src/modules/power-uses/domain/execute-power-saving-consequence.test.ts`

**TDD:** adicionar testes para dano + condição ordenados, resistência, lista vazia, erro posterior sem transição parcial e imutabilidade; confirmar RED; implementar a API plural delegando a `executePowerSavingThrow` e `applySavingThrowConsequences`; confirmar GREEN.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor a função e os tipos plural pelo barrel, preservando a função singular.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um uso plural realiza uma rolagem e uma ação;
- múltiplas consequências mantêm a ordem e o estado original intacto;
- a API singular continua coberta;
- os gates completos passam e a branch de release é atualizada.
