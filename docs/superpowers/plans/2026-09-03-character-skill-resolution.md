# Teste de perícia a partir da ficha — Implementation Plan

> Executar em TDD, separando preparação de dados da fórmula central de `check-resolution`.

**Objetivo:** eliminar a composição implícita de bônus de perícia nos componentes e permitir resolução contextual a partir de uma ficha.

**Spec:** `docs/superpowers/specs/2026-09-03-character-skill-resolution-design.md`

## Task 1: resolução contextual

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- `src/modules/skill-resolution/domain/resolve-character-skill.test.ts`

**TDD:** cobrir composição dos três bônus, circunstâncias, perícia treinada, referências ausentes, valores inválidos, imutabilidade e uma única chamada do roller.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor a resolução contextual e seus tipos sem importar caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- uma ficha produz um teste com modificadores derivados e circunstanciais;
- perícia treinada sem graduação é bloqueada antes da rolagem;
- referências e números inválidos têm erro determinístico;
- a operação delega a fórmula existente e preserva compatibilidade;
- gates completos passam.
