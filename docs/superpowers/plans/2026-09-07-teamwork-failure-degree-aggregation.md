# Teamwork Failure Degree Aggregation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Alinhar a agregação de teamwork à tabela do Cap. 1, p. 16 do PDF,
somando graus de helpers e aplicando o modificador agregado correto.

**Source:** `docs/superpowers/specs/2026-09-07-teamwork-failure-degree-aggregation-design.md`

## Task 1: TDD do resolver genérico

**Files:**

- Test: `src/modules/check-resolution/domain/resolve-check.test.ts`
- Modify: `src/modules/check-resolution/domain/resolve-check.ts`

- [x] **Step 1: Escrever RED**

Cobrir um grau, dois graus e três graus de sucesso agregados; uma e duas
falhas; mistura de sucesso/falha; e ausência de nova rolagem do líder.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/check-resolution/domain/resolve-check.test.ts --no-file-parallelism
```

Esperado: os casos que contradizem a tabela falham.

- [x] **Step 3: Implementar o mínimo**

Calcular grau individual de observabilidade, somar graus assinados e mapear o
total para `+5`, `+2`, `0` ou `-2`.

- [x] **Step 4: Confirmar GREEN**

Reexecutar o foco e a suíte de consumidores de `TeamworkCheckResolution`.

## Task 2: Regressão, documentação e publicação

- [x] **Step 1: Gates**

Executar skill-resolution/session-state, suíte integral, typecheck, lint,
Prettier, build e `git diff --check`.

- [x] **Step 2: Atualizar Obsidian**

Atualizar a nota, índice, mapa, gaps, backlog, tarefas e diário com a regra,
as contagens reais e o próximo limite.

- [x] **Step 3: Commit/push**

Commitar implementação/spec/plan, publicar em `origin/release/general` e
confirmar `origin/main` inalterada.

## Evidência de execução — 2026-09-07

- RED: foco check-resolution `43 passed / 5 failed`, nos limiares antigos de
  `+3`, `+4` e ausência de penalidade.
- GREEN: foco final core + barrel + adaptador `60 passed`.
- Regressão skill-resolution/session-state/extra-effort: `638 passed`.
- Suíte integral: `206` arquivos e `2.081` testes aprovados.
- Gates: `npm run type`, `npm run lint`, Prettier, `git diff --check` e
  `npm run build` aprovados; lint manteve quatro warnings preexistentes.
- Regra implementada: graus assinados agregados mapeados para `+5`, `+2`, `0`
  ou `-2`; o líder não é rolado novamente.
