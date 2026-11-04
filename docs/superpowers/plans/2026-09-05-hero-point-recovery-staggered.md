# Hero Point Recover para Staggered Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que Recover remova o componente Dazed de Staggered, mantendo o componente Hindered.

**Architecture:** O caso composto continuará no domínio de Hero Points, junto dos aliases já existentes. A operação removerá a instância composta e aplicará no mesmo lugar uma instância Hindered localizada, preservando identidade e payload; as projeções existentes de ação e movimento continuarão sendo a fonte de leitura do estado.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-05-hero-point-recovery-staggered-design.md`

## Global Constraints

- Usar como autoridade normativa o PDF primário em inglês, Cap. 1, pp. 17-18 e p. 20.
- Aceitar somente os aliases existentes `abatido` e `staggered` para este downgrade.
- Preservar a imutabilidade de `SessionState` e a identidade da instância recuperada.
- Não alterar `origin/main`; trabalhar e publicar somente em `release/general`.
- Executar TDD: observar os testes novos falharem antes de escrever código de produção.

### Task 1: Implementar o downgrade de Staggered no Recover

**Files:**

- Modify: `src/modules/hero-point-uses/domain/types.ts`
- Modify: `src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts`
- Test: `src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`
- Create: `docs/superpowers/specs/2026-09-05-hero-point-recovery-staggered-design.md`
- Create: `docs/superpowers/plans/2026-09-05-hero-point-recovery-staggered.md`

**Interfaces:**

- Consumes: `executeHeroPointRecovery`, `getSessionActionRestriction` e `getSessionMovementRestriction`.
- Produces: `HeroPointRecoverableConditionId` com `abatido`/`staggered` e `HeroPointRecoveryResult` com `replacementCondition` Hindered para esses aliases.

- [x] **Step 1: Escrever os testes de regressão que falham**

Adicionar casos parametrizados em `execute-hero-point-recovery.test.ts` para `abatido -> impedido` e `staggered -> hindered`, verificando gasto de um ponto, `mode: "downgraded"`, preservação de payload, ação `none` e movimento `hindered`; manter um caso de saldo vazio sem mutação.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

Run: `npx vitest run src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`

Expected: os novos casos falham porque o Recover atual rejeita `abatido` e `staggered`; os casos preexistentes permanecem passando.

- [x] **Step 3: Implementar o mínimo necessário**

Adicionar os aliases à união e à lista de condições recuperáveis. No ramo de downgrade, mapear `exausto`/`exhausted` para `fatigado`, `abatido` para `impedido` e `staggered` para `hindered`, mantendo os demais campos da instância e o mesmo fluxo de eventos.

- [x] **Step 4: Rodar os testes focados e confirmar GREEN**

Run: `npx vitest run src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts`

Expected: todos os testes do módulo passam, incluindo os casos bilingues e a regressão de saldo vazio.

- [x] **Step 5: Formatar, verificar tipos, lint, build e regressão**

Run: `npx prettier --write src/modules/hero-point-uses/domain/types.ts src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts docs/superpowers/specs/2026-09-05-hero-point-recovery-staggered-design.md docs/superpowers/plans/2026-09-05-hero-point-recovery-staggered.md && npm test && npm run type && npm run lint && npm run build && git diff --check`

Expected: comandos terminam com código 0 e nenhuma regressão.

- [x] **Step 6: Commitar a fatia**

```bash
git add src/modules/hero-point-uses/domain/types.ts src/modules/hero-point-uses/domain/execute-hero-point-recovery.ts src/modules/hero-point-uses/domain/execute-hero-point-recovery.test.ts docs/superpowers/specs/2026-09-05-hero-point-recovery-staggered-design.md docs/superpowers/plans/2026-09-05-hero-point-recovery-staggered.md
git commit -m "feat(hero-points): recover staggered conditions"
git push origin release/general
```
