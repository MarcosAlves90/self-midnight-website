# Recuperação heroica de exausto — Implementation Plan

> Executar em TDD, estendendo a operação de recuperação já publicada sem duplicar o gasto ou a remoção de sessão.

**Objetivo:** converter `exausto` em `fatigado` ao gastar um ponto heroico.

**Spec:** `docs/superpowers/specs/2026-09-03-hero-point-recovery-downgrade-design.md`

## Task 1: downgrade contextual

**Modificar:**

- `src/modules/hero-point-uses/domain/types.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts`
- `src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`

**TDD:** cobrir conversão, preservação de metadados, eventos, saldo, concorrência e imutabilidade.

## Task 2: regressão pública

**Modificar:**

- `src/modules/hero-point-uses/index.test.ts`

Confirmar que o barrel existente mantém o contrato de recuperação atualizado.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- `exausto` vira `fatigado` com o mesmo ID e metadados;
- recuperação direta continua funcionando;
- eventos e modo tornam o downgrade observável;
- falhas não expõem consumo parcial;
- `origin/main` permanece intocada.
