# Oposição de rotina — Implementation Plan

> Executar em TDD, adicionando o caso assimétrico ao núcleo de resolução.

**Objetivo:** fechar o gap de oposição de rotina sem simular uma segunda
rolagem nem duplicar a fórmula do d20.

**Spec:** `docs/superpowers/specs/2026-09-03-routine-opposed-checks-design.md`

## Task 1: contrato e resolvedor

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir CD passiva, vitória dos dois lados, uma única rolagem,
validação pré-roller, naturais do lado ativo e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/application/roll-check.test.ts`

Expor request, resultado e operação sem quebrar a API de oposição normal.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- rotina gera a CD correta a partir do modificador passivo;
- somente o lado ativo é rolado;
- margem, grau e explicação continuam usando o núcleo comum;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
