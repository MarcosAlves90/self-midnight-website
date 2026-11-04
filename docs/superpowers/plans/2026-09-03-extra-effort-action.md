# Ação adicional por esforço extra — Implementation Plan

> Executar em TDD, coordenando `SessionState` e `EncounterState` sem colocar recursos transitórios no build.

**Objetivo:** executar o benefício `action` do esforço extra.

**Spec:** `docs/superpowers/specs/2026-09-03-extra-effort-action-design.md`

## Task 1: concessão no encontro

**Modificar:**

- `src/modules/encounter-state/domain/types.ts`
- `src/modules/encounter-state/domain/encounter-state.ts`
- `src/modules/encounter-state/domain/encounter-state.test.ts`

**TDD:** cobrir concessão válida, origem, ação permitida, participante ativo, encontro iniciado, imutabilidade e preservação dos demais saldos.

## Task 2: caso de uso entre estados

**Criar/modificar:**

- `src/modules/extra-effort-uses/domain/execute-extra-effort-action.ts`
- `src/modules/extra-effort-uses/domain/execute-extra-effort-action.test.ts`
- `src/modules/extra-effort-uses/index.ts`
- `src/modules/extra-effort-uses/index.test.ts`

Confirmar fadiga pendente, limite por `turnKey`, estados imutáveis e contrato público.

## Task 3: documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- esforço extra concede uma ação padrão ou de movimento no turno ativo;
- uso duplicado no turno falha sem alterar sessão/encontro;
- fadiga pendente é criada, mas não aplicada implicitamente;
- evento de encontro exige origem explícita;
- `origin/main` permanece intocada.
