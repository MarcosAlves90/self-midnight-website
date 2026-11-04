# Nova tentativa com ponto heroico — Implementation Plan

> Executar em TDD, compondo `check-resolution` e `session-state` sem duplicar regra ou expor transição parcial.

**Objetivo:** gastar um ponto heroico de forma atômica ao repetir um teste.

**Spec:** `docs/superpowers/specs/2026-09-03-hero-point-reroll-design.md`

## Task 1: composição transacional

**Modificar/criar:**

- `src/modules/hero-point-uses/domain/execute-hero-point-reroll.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-reroll.test.ts`
- `src/modules/hero-point-uses/domain/types.ts`

**TDD:** cobrir saldo, participante, uma rolagem, evento de propósito, resultado anterior, falha sem consumo, imutabilidade e estados legados.

## Task 2: API pública

**Modificar/criar:**

- `src/modules/hero-point-uses/index.ts`
- `src/modules/hero-point-uses/index.test.ts`

Expor a operação e os tipos sem exigir caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- saldo é validado antes do roller;
- sucesso retorna novo resultado e saldo decrementado em um ponto;
- qualquer falha deixa o estado original intacto;
- o evento registra `purpose: "reroll"`;
- não há alteração em `origin/main`.
