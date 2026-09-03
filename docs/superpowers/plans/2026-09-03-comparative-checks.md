# Testes comparativos — Implementation Plan

> Executar em TDD, adicionando a comparação sem misturá-la à oposição com CD.

**Objetivo:** fechar o gap de testes comparativos com um contrato determinístico
e um desempate de d20 somente quando as graduações forem iguais.

**Spec:** `docs/superpowers/specs/2026-09-03-comparative-checks-design.md`

## Task 1: contrato e resolvedor

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir vitória por graduação, empate com d20, empate de d20,
validação pré-roller e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/check-resolution/index.ts`
- `src/modules/check-resolution/application/roll-check.test.ts`

Expor a comparação sem quebrar oposição normal ou de rotina.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- maior graduação vence sem rolagem;
- empate de graduação rola um d20 por lado;
- empate de d20 permanece explícito e não cria regra não documentada;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
