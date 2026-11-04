# Nova tentativa por esforço extra — Implementation Plan

> Executar em TDD, reutilizando o resolvedor de nova tentativa e o evento de recursos de sessão.

**Objetivo:** executar `ExtraEffortBenefit: "reroll"`.

**Spec:** `docs/superpowers/specs/2026-09-03-extra-effort-reroll-design.md`

## Task 1: caso de uso

**Criar:**

- `src/modules/extra-effort-uses/domain/execute-extra-effort-reroll.ts`
- `src/modules/extra-effort-uses/domain/execute-extra-effort-reroll.test.ts`

**TDD:** cobrir nova rolagem, contexto anterior, d20 observado, fadiga pendente, limite de turno, roller inválido/erro, estado ausente e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/extra-effort-uses/index.ts`
- `src/modules/extra-effort-uses/index.test.ts`

Expor a operação e seus tipos sem importar internals.

## Task 3: documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- nova tentativa com esforço extra funciona sem ponto heroico;
- repetição no mesmo turno falha sem alterar estado;
- roller e resolução continuam no módulo genérico;
- `origin/main` permanece intocada.
