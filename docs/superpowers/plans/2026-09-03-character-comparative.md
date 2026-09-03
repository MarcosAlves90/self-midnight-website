# Teste comparativo de perícias a partir de fichas — Implementation Plan

> Executar em TDD, conectando `Skill.value` ao núcleo comparativo.

**Objetivo:** fechar o adaptador de comparação para perícias selecionadas em
fichas sem misturar modificadores de testes opostos.

**Spec:** `docs/superpowers/specs/2026-09-03-character-comparative-design.md`

## Task 1: adaptador contextual

**Modificar/criar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-comparative.ts`
- `src/modules/skill-resolution/domain/resolve-character-comparative.test.ts`

**TDD:** cobrir graduações, ids, vitória sem rolagem, empate delegado,
graduação ausente, valores inválidos e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor adaptador e tipos sem caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- graduações de ficha são comparadas sem bônus implícito;
- empate usa o mecanismo comum de d20;
- ids e request permanecem rastreáveis;
- gates completos passam.
