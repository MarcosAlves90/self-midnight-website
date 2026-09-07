# Concentration Affliction Due Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expor uma consulta pura para selecionar tokens de Aflição com Concentração devidos em uma chave de turno explícita.

**Architecture:** Reutilizar o validator/clone do ledger existente. A consulta ficará no módulo de domínio de Aflição com Concentração e será exportada pelo barrel de power-uses; não haverá integração com scheduler, UI ou Firebase.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-07-concentration-affliction-due-selection-design.md`

## Global Constraints

- A regra normativa é o PDF inglês, Cap. 6, p. 149.
- Seleção não executa ação padrão, salvamento ou consequência.
- Preservar ordem, imutabilidade, compatibilidade e os contratos atuais do ledger.

---

### Task 1: Consulta pura de tokens devidos

**Files:**

- Modify: `src/modules/power-uses/domain/concentration-affliction-ledger.ts`
- Modify: `src/modules/power-uses/index.ts`
- Test: `src/modules/power-uses/domain/concentration-affliction-ledger.test.ts`

**Interfaces:**

- Consumes: `PowerConcentrationAffliction`, `validatePowerConcentrationAfflictionLedger` e clone do ledger existente.
- Produces: `getDuePowerConcentrationAfflictions(concentrations, turnKey)`.

- [x] **Step 1: Write the failing test**

  Cobrir seleção exata por `nextMaintenanceTurnKey`, preservação da ordem,
  clone do resultado, entrada vazia e chave vazia.

- [x] **Step 2: Run test to verify it fails**

  Run: `npx vitest run src/modules/power-uses/domain/concentration-affliction-ledger.test.ts --no-file-parallelism`

  Expected: falha porque `getDuePowerConcentrationAfflictions` ainda não é
  exportada.

- [x] **Step 3: Write minimal implementation**

  Validar a lista, validar `turnKey`, filtrar igualdade exata e clonar apenas
  os tokens selecionados.

- [x] **Step 4: Run test to verify it passes**

  Run: `npx vitest run src/modules/power-uses/domain/concentration-affliction-ledger.test.ts --no-file-parallelism`

- [x] **Step 5: Export the public query and format changed files**

  Exportar a consulta em `src/modules/power-uses/index.ts` e rodar Prettier
  somente nos arquivos alterados.

- [x] **Step 6: Run focused regression**

  Run: `npx vitest run src/modules/power-uses/domain/concentration-affliction-ledger.test.ts src/modules/encounter-state/domain/encounter-state.test.ts src/modules/encounter-state/domain/encounter-event-journal.test.ts --no-file-parallelism`

- [x] **Step 7: Commit**

  Commit: `feat: select due concentration afflictions`.

### Task 2: Gates, documentação e publicação

**Files:**

- Modify: `docs/superpowers/plans/2026-09-07-concentration-affliction-due-selection.md`
- Create/modify: Obsidian note, README, índice, mapa, gaps, backlog, tarefas e diário.

- [x] **Step 1: Run full gates**

  Executar `npm test`, `npm run type`, `npm run lint`, Prettier direcionado,
  `npm run build` e `git -c core.whitespace=cr-at-eol diff --check`.

- [x] **Step 2: Record evidence**

  Registrar PDF, mecanismo, limites, contagens e hash real do commit no
  Obsidian, mantendo wikilinks existentes.

- [x] **Step 3: Commit documentation**

  Commit: `docs: close concentration affliction due selection slice`.

- [x] **Step 4: Push and verify branches**

  Publicar `release/general`, confirmar que a branch local está limpa e que
  `origin/main` não mudou.

## Resultado

- RED confirmou a ausência de `getDuePowerConcentrationAfflictions`.
- GREEN confirmou seleção por igualdade exata, preservação de ordem, clone
  profundo e rejeição de chave vazia.
- Foco: 86 testes; suíte: 204 arquivos/2.034 testes.
- Typecheck, lint (0 erros/4 avisos históricos), Prettier, build e diff check
  aprovados.
- Implementação publicada em `c51c3df`; documentação desta fatia foi fechada
  no commit seguinte e publicada em `origin/release/general`.
- `origin/main` permaneceu em `3a1390c992f8b44f0ef260e345c28302bc596123`.
- Limite preservado: sem scheduler, ação padrão, salvamento, consequência,
  inferência de turno/participante ou integração UI/Firebase.
