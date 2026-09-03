# Nova tentativa heroica melhorada — Implementation Plan

> Executar em TDD, corrigindo somente a política especial do ponto heroico.

**Objetivo:** aplicar a melhoria oficial ao reroll financiado por ponto heroico sem alterar o reroll genérico.

**Spec:** `docs/superpowers/specs/2026-09-03-improved-hero-point-reroll-design.md`

## Task 1: política melhorada

**Modificar:**

- `src/modules/hero-point-uses/domain/types.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-reroll.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-reroll.test.ts`

**TDD:** cobrir ajuste 1–10, preservação 11–20, escolha do melhor d20, d20 inválido, uma rolagem, saldo e imutabilidade.

## Task 2: regressão pública

**Modificar:**

- `src/modules/hero-point-uses/index.test.ts`

Confirmar que o barrel continua expondo o contrato atualizado.

## Task 3: revisão, documentação e gates

Atualizar os ledgers e notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- reroll heroico retorna d20 bruto e efetivo;
- resultado efetivo usa o melhor valor sob a regra 1–10 + 10;
- operação genérica continua sem melhoria implícita;
- falhas não consomem ponto no estado observável;
- `origin/main` permanece intocada.
