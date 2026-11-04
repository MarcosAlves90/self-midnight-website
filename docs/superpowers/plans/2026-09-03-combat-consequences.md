# Consequências de salvamento — Implementation Plan

> Executar em TDD, preservando a separação entre resolução, consequência e estado.

**Objetivo:** aplicar consequências explícitas de um salvamento falho em `SessionState`.

**Spec:** `docs/superpowers/specs/2026-09-03-combat-consequences-design.md`

## Task 1: contrato e aplicação pura

**Criar:**

- `src/modules/combat-consequences/domain/types.ts`
- `src/modules/combat-consequences/domain/apply-saving-throw-consequence.ts`
- `src/modules/combat-consequences/domain/apply-saving-throw-consequence.test.ts`

**TDD:** testar salvamento resistido sem evento, falha aplicando dano/fadiga/condição, alvo divergente, validação, atomicidade e imutabilidade; confirmar RED; implementar delegando a `applySessionEvent`; confirmar GREEN e typecheck.

## Task 2: API pública

**Criar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor a função e os tipos próprios sem acoplar consumidores aos arquivos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian relacionadas. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um salvamento falho pode alterar `SessionState` por um evento tipado;
- salvamento resistido é um no-op observável;
- resolução e consequência não repetem cálculo nem mutam estado;
- fórmulas ainda não modeladas continuam registradas como gaps.
