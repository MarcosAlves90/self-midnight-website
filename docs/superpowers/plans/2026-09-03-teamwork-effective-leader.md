# Resultado do líder com auxílio — Implementation Plan

> Executar em TDD, expondo o resultado bruto e o resultado efetivo sem nova rolagem.

**Objetivo:** fechar a aplicação mecânica do auxílio de equipe no resultado do
líder, mantendo a contabilidade existente.

**Spec:** `docs/superpowers/specs/2026-09-03-teamwork-effective-leader-design.md`

## Task 1: resultado efetivo

**Modificar:**

- `src/modules/check-resolution/domain/types.ts`
- `src/modules/check-resolution/domain/resolve-check.ts`
- `src/modules/check-resolution/domain/resolve-check.test.ts`

**TDD:** cobrir bônus aplicado, d20 preservado, ausência de nova rolagem,
bônus zero, naturais e imutabilidade.

## Task 2: API pública/regressão

**Modificar:**

- `src/modules/check-resolution/application/roll-check.test.ts`

Confirmar que a operação pública continua expondo o resultado efetivo.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- resultado bruto e efetivo são distinguíveis;
- bônus é aplicado sem nova aleatoriedade;
- bônus zero não altera o resultado;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
