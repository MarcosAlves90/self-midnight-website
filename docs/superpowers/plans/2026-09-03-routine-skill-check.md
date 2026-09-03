# Teste de rotina de perícia — Implementation Plan

> Executar em TDD, compondo o adaptador de perícia existente sobre um d20 fixo em 10.

**Objetivo:** fechar o gap de rotina sem misturar decisão contextual com rolagem aleatória.

**Spec:** `docs/superpowers/specs/2026-09-03-routine-skill-check-design.md`

## Task 1: operação determinística

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-skill.ts`
- `src/modules/skill-resolution/domain/resolve-skill.test.ts`

**TDD:** cobrir resultado com d20 efetivo 10, rotina insuficiente, `mode`, ausência de natural e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor a operação e o tipo de resultado.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- rotina calcula como d20 10 sem aleatoriedade;
- rolagem normal permanece disponível separadamente;
- resultado indica o modo escolhido;
- contratos anteriores permanecem compatíveis;
- gates completos passam.
