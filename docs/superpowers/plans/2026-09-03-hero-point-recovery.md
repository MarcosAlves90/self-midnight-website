# Recuperação com ponto heroico — Implementation Plan

> Executar em TDD, compondo o propósito de recuperação com as transições puras de sessão.

**Objetivo:** remover uma condição recuperável por ponto heroico, sem ação e sem mutação parcial.

**Spec:** `docs/superpowers/specs/2026-09-03-hero-point-recovery-design.md`

## Task 1: composição de recuperação

**Modificar/criar:**

- `src/modules/hero-point-uses/domain/types.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`

**TDD:** cobrir três condições, condição não removível, instância ausente, saldo, eventos, imutabilidade e participante legado.

## Task 2: API pública

**Modificar:**

- `src/modules/hero-point-uses/index.ts`
- `src/modules/hero-point-uses/index.test.ts`

Expor a operação e os tipos pelo barrel existente.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- remoção de tonto/fatigado/atordoado gasta um ponto e não usa ação;
- falhas preservam estado original;
- `exausto → fatigado` permanece explicitamente pendente;
- operação é pura e testável;
- `origin/main` permanece intocada.
