# Testes opostos — Implementation Plan

> Executar em TDD, adicionando o resolvedor genérico sobre o núcleo de checks.

**Objetivo:** fechar o gap de oposição para perícias, poderes e habilidades sem copiar a fórmula de d20.

**Spec:** `docs/superpowers/specs/2026-09-03-opposed-checks-design.md`

## Task 1: resolvedor de oposição

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir vitória por total, vitória por bônus em empate, desempate por d20, uma única resolução por lado, alvos recíprocos, naturais e validação pré-roller.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/application/roll-check.test.ts`

Expor request, resultado e operação sem quebrar a API de rolagem simples.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- dois lados são resolvidos e o vencedor é determinado pelos critérios do livro;
- empate completo usa d20 único de desempate;
- resultados recíprocos continuam explicáveis;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
