# Líder efetivo de equipe a partir de ficha — Implementation Plan

> Executar em TDD, propagando a saída efetiva do núcleo sem nova resolução.

**Objetivo:** fechar a saída contextual do auxílio de equipe para fichas.

**Spec:** `docs/superpowers/specs/2026-09-03-character-effective-teamwork-design.md`

## Task 1: contrato e adaptador

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts`

**TDD:** cobrir identidade do líder bruto/efetivo, d20 preservado, bônus
aplicado, ausência de nova rolagem e imutabilidade.

## Task 2: API/regressão

**Modificar:**

- `src/modules/skill-resolution/index.test.ts`

Confirmar que a resolução pública continua expondo o líder efetivo.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- adaptador contextual expõe líder bruto e efetivo;
- ids são preservados;
- não há rolagem adicional ou fórmula duplicada;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
