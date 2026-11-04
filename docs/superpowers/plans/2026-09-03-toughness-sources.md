# Toughness Sources Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projetar Protection e Defensive Roll no valor efetivo de Toughness.

**Architecture:** Um módulo `projectCharacterToughness` delega a base para a
projeção compartilhada de defesas, lê somente Protection permanente e a
vantagem canônica de Defensive Roll, e é consumido pelo adaptador de
salvamentos. A tela de status usa o mesmo módulo para não exibir um total
divergente do motor.

**Tech Stack:** TypeScript, Vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-toughness-sources-design.md`

## Global Constraints

- Usar o PDF em inglês, Cap. 5, p. 135, e Cap. 6, p. 174.
- Reutilizar `projectCharacterDefenses` e `getPowerEffectProfile`.
- Não contar efeitos sustentados sem estado de ativação.
- Não inferir fontes não representadas na ficha.
- Seguir TDD com RED observável antes do código de produção.

---

### Task 1: Criar a projeção de Toughness

**Files:**
- Create: `src/modules/character-defense/domain/project-character-toughness.ts`
- Create: `src/modules/character-defense/domain/project-character-toughness.test.ts`
- Modify: `src/modules/character-defense/domain/types.ts`
- Modify: `src/modules/character-defense/index.ts`
- Modify: `src/modules/advantages/catalog.ts`
- Modify: `src/modules/advantages/catalog.test.ts`

- [x] **Step 1: Escrever testes vermelhos**

  Cobrir Protection permanente, rank em `effectOptions`, Defensive Roll ativo,
  supressão por Vulnerável/Indefeso, VIG enfraquecida e Protection sustentada.

- [x] **Step 2: Confirmar RED**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-toughness.test.ts src/modules/advantages/catalog.test.ts`

  Expected: FAIL porque o módulo e a vantagem canônica ainda não existem.

- [x] **Step 3: Implementar o mínimo**

  Criar a projeção e registrar `rolamento_defensivo`; manter Protection
  sustentada fora do total por falta de estado ativo.

- [x] **Step 4: Confirmar GREEN**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-toughness.test.ts src/modules/advantages/catalog.test.ts`

  Expected: PASS sem alterar projeções sem fontes adicionais.

### Task 2: Integrar consumidores

**Files:**
- Modify: `src/modules/combat-resolution/domain/create-character-saving-throw-modifier.ts`
- Modify: `src/components/pages/status/advanced-status/advanced-status.tsx`
- Modify: testes de integração de salvamento/dano quando necessário.

- [x] **Step 1: Escrever regressões de consumidor**

  Confirmar que Resistência de salvamento e dano usam Toughness projetada, sem
  mudar Fortitude/Vontade ou requests legados.

- [x] **Step 2: Implementar integração**

  Usar `projectCharacterToughness` apenas para `resistencia` e encaminhar
  poderes/vantagens da ficha na tela de status.

- [x] **Step 3: Confirmar GREEN**

  Run: `npm test -- --run`.

### Task 3: Validar e publicar

- [x] **Step 1: Rodar gates completos**

  Run: `npm test -- --run && npm run type && npm run lint && npm run build && git diff --check`.

- [x] **Step 2: Registrar ledger e atualizar Obsidian**

  Separar regra, evidência, limites, estado de ativação ausente e hashes reais.

- [x] **Step 3: Commit e push**

  ```bash
  git commit -m "feat(character-defense): project toughness sources"
  git push origin release/general
  ```

- [x] **Step 4: Commit da documentação e push**

  ```bash
  git commit -m "docs: finalize toughness sources ledger"
  git push origin release/general
  ```
