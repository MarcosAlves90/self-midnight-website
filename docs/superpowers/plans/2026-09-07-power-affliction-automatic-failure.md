# Power Affliction Automatic Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** transportar a falha automática de Absent Ability para o primeiro
caller de Affliction sem inventar grau ou condição.

**Architecture:** criar um wrapper paralelo no boundary de Affliction, reutilizar
`executePowerSavingThrowWithSessionOutcome` e manter
`executePowerSavingThrowWithAffliction` compatível.

**Spec:** `docs/superpowers/specs/2026-09-07-power-affliction-automatic-failure-design.md`

## Global constraints

- Fonte normativa: PDF inglês, Cap. 3, p. 109 e Cap. 6, p. 149.
- `automatic-failure` não contém `SavingThrowResolution` e não aplica estágio.
- Ação/temporários devem ser consumidos uma única vez pelo boundary de sessão.
- Não escolher condição ou grau por conveniência de implementação.

### Task 1: Provar o contrato com TDD

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] RED: testar Affliction com `targetCharacter` e VIG ausente, roller sem
      chamadas, `kind`, `application: null`, ausência de condições e ação
      consumida; testar ficha elegível com aplicação normal.
- [x] GREEN: exportar o wrapper público pelo barrel.

### Task 2: Implementar o wrapper paralelo

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`

- [x] Permitir `targetCharacter` no request de uso de Affliction.
- [x] Reutilizar stages e `executePowerSavingThrowWithSessionOutcome`.
- [x] Retornar `not-applied` sem chamar `applyAfflictionStage` no ramo
      automático.
- [x] Delegar ao caminho legado no ramo `resolved`.

### Task 3: Validar e documentar

- [x] Rodar foco, regressão de power/consequências, suíte, typecheck, lint,
      Prettier, build e diff check.
- [x] Atualizar Obsidian, README, mapa, gaps, backlog, tarefas e diário.
- [x] Commit/push e verificar `origin/main` preservada.

## Evidence

- TDD RED: 3 falhas antes da API; GREEN: foco/barrel 88 testes.
- Regressão power/combate/consequências: 78 arquivos, 895 testes.
- Suíte integral: 207 arquivos, 2.101 testes.
- Typecheck, lint, Prettier, build e diff check aprovados.
- `automatic-failure` consome ação/temporários via boundary de sessão, mas
  não cria condição porque o PDF não determina o grau dessa falha.
