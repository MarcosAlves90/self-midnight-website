# Auxílio de equipe — Implementation Plan

> Executar em TDD, compondo testes do líder e dos ajudantes sobre o núcleo.

**Objetivo:** fechar o gap de auxílio de equipe sem esconder rolagens ou
misturar o bônus calculado com a aplicação do resultado.

**Spec:** `docs/superpowers/specs/2026-09-03-teamwork-checks-design.md`

## Task 1: contrato e resolvedor

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir CD 10, faixas de bônus, falha, múltiplos ajudantes,
sequência/quantidade de rolagens, validação pré-roller e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/application/roll-check.test.ts`

Expor auxílio de equipe sem quebrar os contratos de check existentes.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- líder e ajudantes são resolvidos de forma explícita;
- bônus individual e total seguem CD 10 e as faixas do livro;
- nenhum roller é chamado para uma entrada inválida;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
