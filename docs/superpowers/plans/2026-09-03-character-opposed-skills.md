# Teste oposto de perícias a partir de fichas — Implementation Plan

> Executar em TDD, compondo a projeção de perícia com o núcleo genérico de oposição.

**Objetivo:** fechar a integração de oposição entre duas fichas sem acoplar o resolvedor a repositório ou UI.

**Spec:** `docs/superpowers/specs/2026-09-03-character-opposed-skills-design.md`

## Task 1: adaptador contextual

**Criar:**

- `src/modules/skill-resolution/domain/resolve-opposed-character-skill.ts`
- `src/modules/skill-resolution/domain/resolve-opposed-character-skill.test.ts`

**TDD:** cobrir bônus derivados de ambos os lados, circunstâncias, ids preservados, desempate delegado, treinamento/referências inválidos, uma única sequência de rolagens e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor o adaptador e os tipos sem caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- duas fichas geram oposição com modificadores auditáveis;
- ator e perícia de cada lado permanecem no resultado;
- critérios de desempate continuam no núcleo;
- entradas inválidas não iniciam rolagem;
- gates completos passam.
