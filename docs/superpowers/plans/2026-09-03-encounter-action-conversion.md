# Conversão de ação no encontro — Implementation Plan

> Executar em TDD, mantendo a economia de ações centralizada em `encounter-state`.

**Objetivo:** permitir `standard → move` no turno ativo.

**Spec:** `docs/superpowers/specs/2026-09-03-encounter-action-conversion-design.md`

## Task 1: transição de domínio

**Modificar:**

- `src/modules/encounter-state/domain/types.ts`
- `src/modules/encounter-state/domain/encounter-state.ts`
- `src/modules/encounter-state/domain/encounter-state.test.ts`

**TDD:** cobrir conversão válida, saldo de origem, turno ativo, destino/origem inválidos, imutabilidade e preservação de outros participantes.

## Task 2: helper público

**Modificar:**

- `src/modules/combat-actions/domain/convert-encounter-action.ts`
- `src/modules/combat-actions/index.ts`
- `src/modules/combat-actions/index.test.ts`

Confirmar que a API cria somente a conversão prevista e deixa a aplicação para o estado do encontro.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- `standard → move` funciona apenas para o participante ativo;
- nenhum caminho existente de consumo direto é quebrado;
- conversão inválida deixa estado e orçamento originais intactos;
- existe contrato público testado;
- `origin/main` permanece intocada.
