# Character Teamwork Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Adicionar outcome de falha automática ao caller de teamwork sem
inventar grau de falha ou alterar o resolver legado.

**Architecture:** O adaptador consulta cada participante com o preflight
compartilhado. Ausência produz uma união discriminada com falhas por papel; o
caminho elegível delega ao `resolveCharacterTeamworkCheck` existente.

**Source:** `docs/superpowers/specs/2026-09-07-character-teamwork-absent-ability-design.md`

## Task 1: Testes RED e contrato de domínio

**Files:**

- Modify: `src/modules/skill-resolution/domain/types.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts`

- [x] **Step 1: Escrever RED**

Adicionar cenários de líder ausente, ajudante ausente, ausências múltiplas e
request elegível. Verificar papel/índice, ordem, ausência de resultado/d20,
não-rolagem, delegação e imutabilidade.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts --no-file-parallelism
```

Esperado: import do novo wrapper/tipo ausente.

- [x] **Step 3: Declarar tipos**

Adicionar `CharacterTeamworkAutomaticFailure` e
`CharacterTeamworkCheckOutcome` como união discriminada.

## Task 2: Implementação mínima e API pública

**Files:**

- Modify: `src/modules/skill-resolution/domain/resolve-character-teamwork.ts`
- Modify: `src/modules/skill-resolution/index.ts`
- Test: `src/modules/skill-resolution/index.test.ts`

- [x] **Step 1: Preflight compartilhado**

Consultar líder e ajudantes antes de chamar o resolver ou o roller; retornar
falhas em ordem determinística e preservar request/sessão.

- [x] **Step 2: GREEN focado**

Executar teste de domínio e barrel; validar que o caminho elegível delega.

- [x] **Step 3: Expor barrel**

Exportar função e tipos sem remover exports existentes.

## Task 3: Gates, documentação e publicação

- [x] **Step 1: Regressão**

Executar skill-resolution/session-state e suíte integral.

- [x] **Step 2: Gates estáticos**

Executar typecheck, lint, Prettier, build e `git diff --check`.

- [x] **Step 3: Atualizar Obsidian**

Atualizar nota de pesquisa, índice, mapa, gaps, backlog, tarefas e diário com
fonte, decisão, evidência e limite do grau automático.

- [x] **Step 4: Commit e push**

Commitar implementação/spec/plan, publicar em `origin/release/general` e
confirmar que `origin/main` não mudou.

## Evidência de execução — 2026-09-07

- RED: foco teamwork + barrel `20 passed / 6 failed`, apenas pela função nova
  ainda inexistente.
- GREEN: foco teamwork + barrel `26 passed`; regressão
  `skill-resolution` + `session-state` `530 passed`.
- Suíte integral: `206` arquivos e `2.079` testes aprovados.
- Gates: `npm run type`, `npm run lint`, Prettier, `git diff --check` e
  `npm run build` aprovados; lint manteve quatro warnings preexistentes.
- Contrato: preflight ordenado de líder/ajudantes, falha por papel/índice e
  nenhum d20/resultado quando a fonte não fornece grau automático.
- Limite: o cálculo legado de `-2` para duas ou mais falhas numéricas de
  ajudantes permanece uma lacuna separada.
