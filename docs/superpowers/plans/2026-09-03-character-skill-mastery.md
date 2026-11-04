# Skill Mastery contextual — Implementation Plan

> Executar em TDD, conectando a política de domínio à ficha real.

**Objetivo:** permitir Skill Mastery com a mesma projeção de perícia da ficha.

**Spec:** `docs/superpowers/specs/2026-09-03-character-skill-mastery-design.md`

## Task 1: adaptador contextual

**Modificar/criar:**

- `src/modules/skill-resolution/domain/resolve-character-skill-mastery.ts`
- `src/modules/skill-resolution/domain/resolve-character-skill-mastery.test.ts`
- `src/modules/skill-resolution/domain/types.ts`

**TDD:** cobrir composição, IDs dominados, d20 fixo, perícia não dominada,
treinamento, referências e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor adaptador e tipos sem caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- ficha usa Skill Mastery somente para ID dominado;
- projeção é compartilhada;
- operação é determinística e imutável;
- formato persistido da vantagem não é inventado;
- gates completos passam.
