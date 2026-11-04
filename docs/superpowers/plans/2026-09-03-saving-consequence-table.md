# Tabela declarativa de consequências de salvamento — Implementation Plan

> Executar em TDD, mantendo seleção e aplicação como responsabilidades separadas.

**Objetivo:** preparar regras de efeito por grau sem inferência editorial.

**Spec:** `docs/superpowers/specs/2026-09-03-saving-consequence-table-design.md`

## Task 1: seletor puro

**Criar:**

- `src/modules/combat-consequences/domain/select-saving-throw-consequences.ts`
- `src/modules/combat-consequences/domain/select-saving-throw-consequences.test.ts`

**TDD:** cobrir maior limiar, tabela fora de ordem, resistência, ausência de limiar, entradas vazias/duplicadas, graus inválidos e imutabilidade; confirmar RED; implementar seleção pura.

## Task 2: API pública

**Modificar:**

- `src/modules/combat-consequences/index.ts`
- `src/modules/combat-consequences/index.test.ts`

Expor o seletor e seus tipos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- uma tabela explícita seleciona consequências por grau;
- o resultado não aplica estado nem muda a entrada;
- resistência/no-threshold são no-op;
- futuras integrações podem reutilizar o contrato sem duplicar seleção.
