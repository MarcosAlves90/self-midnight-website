# Auxílio de equipe a partir de fichas — Implementation Plan

> Executar em TDD, reutilizando projeção de perícia e o núcleo de equipe.

**Objetivo:** fechar o adaptador contextual de auxílio sem acoplar resolução a
repositório, UI ou estado de sessão.

**Spec:** `docs/superpowers/specs/2026-09-03-character-teamwork-design.md`

## Task 1: participante compartilhado e adaptador

**Modificar/criar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.ts`
- `src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts`

**TDD:** cobrir composição de líder/ajudantes, ids, bônus, treinamento,
referências inválidas, circunstâncias e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor adaptador e tipos sem caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte,
build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- fichas hidratadas geram auxílio de equipe com identidade preservada;
- projeção de perícia não é duplicada;
- entradas inválidas falham antes da rolagem;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
