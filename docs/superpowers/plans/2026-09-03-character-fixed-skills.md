# Testes fixos de perícia a partir de fichas — Implementation Plan

> Executar em TDD, reutilizando a composição existente de perícia.

**Objetivo:** fechar os adaptadores contextuais das três operações fixas de
perícia.

**Spec:** `docs/superpowers/specs/2026-09-03-character-fixed-skills-design.md`

## Task 1: composição compartilhada e adaptadores

**Modificar/criar:**

- `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- `src/modules/skill-resolution/domain/resolve-character-fixed-skill.ts`
- `src/modules/skill-resolution/domain/resolve-character-fixed-skill.test.ts`
- `src/modules/skill-resolution/domain/types.ts`

**TDD:** cobrir os três modos, composição, escolha 1 inelegível, referências,
treinamento, ausência de aleatoriedade e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor adaptadores e tipos sem caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- fichas suportam escolher 1/10/20 com a mesma composição;
- condições narrativas continuam no chamador;
- nenhuma operação consulta aleatoriedade;
- gates completos passam.
