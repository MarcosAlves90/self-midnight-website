# Reações no encontro — Implementation Plan

> Executar em TDD, reaproveitando o evento de ação sem inventar orçamento para reações.

**Objetivo:** permitir `reaction` fora do turno ativo.

**Spec:** `docs/superpowers/specs/2026-09-03-encounter-reactions-design.md`

## Task 1: contrato e estado

**Modificar:**

- `src/modules/encounter-state/domain/types.ts`
- `src/modules/encounter-state/domain/encounter-state.ts`
- `src/modules/encounter-state/domain/encounter-state.test.ts`

**TDD:** cobrir reação válida fora do turno, imutabilidade, participante inexistente, encontro não iniciado e preservação dos três saldos.

## Task 2: ponte pública e regressão

**Modificar:**

- `src/modules/combat-actions/domain/consume-encounter-action.ts`
- `src/modules/combat-actions/index.test.ts`

Confirmar que a ponte emite reação sem exigir turno ativo e que executores de turno permanecem compatíveis.

## Task 3: documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- reação é uma ação declarada e serializável;
- reação válida fora do turno passa sem alterar o orçamento;
- ações existentes e suas validações não mudam;
- `origin/main` permanece intocada.
