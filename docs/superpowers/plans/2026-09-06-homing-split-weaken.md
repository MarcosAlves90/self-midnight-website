# Homing + Split + Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir retries de Homing com Enfraquecer em Split, conservando o rank efetivo de cada parcela.

**Architecture:** Reutilizar a fila especializada de Homing + Multiattack + Weaken com uma entrada de rank por parcela. Ampliar o executor unitário por meio de um snapshot opcional de `effectRank`, deixando o comportamento legado derivar `power.rank` quando o campo não existir.

**Tech Stack:** TypeScript, Vitest, npm scripts, Obsidian Markdown.

**Spec:** `docs/superpowers/specs/2026-09-06-homing-split-weaken-design.md`

## Global Constraints

- Usar o PDF inglês como autoridade para Homing, Split e Weaken; tratar a fila agregada como inferência explícita.
- Alterar somente o contrato de Split + Homing + Enfraquecer e o plumbing necessário de rank; Dano, Aflição, UI, persistência e autorização ficam fora.
- Preservar ação padrão inicial, uma checagem livre por turno, orçamento global, ranks por parcela e compatibilidade sem `effectRank`.
- Todo comportamento novo precisa de RED observado antes do código de produção.
- Publicar somente em `origin/release/general`; manter `origin/main` intocada.

---

### Task 1: Especificar a fila de Split em RED

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

**Interfaces:**

- Consumes: `PowerSplitWeakenRequest` e parcelas explícitas.
- Produces: testes para publicação e consumo de
  `PowerHomingMultiTargetWeakenRequest` com `effectRank` por entrada.

- [x] Adicionar poder ranged com Split + duas aplicações de Homing.
- [x] Escrever teste de dois misses que verifica ranks `[2, 3]`, trait,
      resistência e orçamento global.
- [x] Escrever teste de retry hit no alvo de rank 3 verificando ação livre,
      CD 13, `WeakenedTrait.maximum = 3` e alvo removido.
- [x] Escrever teste de miss ordinário que mantém a entrada e consome uma
      tentativa.
- [x] Rodar o foco e confirmar RED pela ausência do executor/integração.

### Task 2: Transportar snapshot de rank no executor unitário

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/progressive-weaken-schedule.ts`
- Modify: `src/modules/power-uses/domain/execute-secondary-power-attack-weaken.ts`

**Interfaces:**

- Consumes: `PowerAttackWithWeakenRequest.effectRank?`.
- Produces: resistência, agendas e traits usando o snapshot quando presente.

- [x] Escrever e executar teste unitário de rank override.
- [x] Validar `effectRank` opcional, inteiro não negativo e não maior que o
      rank do poder.
- [x] Usar o rank opcional no resolver, em Progressive e em Secondary; sem ele
      preservar exatamente o caminho legado.
- [x] Rodar testes unitários de Weaken, Progressive e Secondary.

### Task 3: Integrar Split + Homing + Weaken

**Files:**

- Create or modify: `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

**Interfaces:**

- Consumes: fila base de Split com `effectRank` por miss.
- Produces: fila especializada e retry público já usado por Multiattack,
  agora com rank efetivo por entrada.

- [x] Ampliar a entrada da fila especializada com `effectRank` e validar
      consistência, rank positivo, lock, ator, turno e orçamento.
- [x] Permitir a integração no wrapper Split e converter somente misses em
      requests completos de Enfraquecer.
- [x] Preservar rank nos retries e expor funções/tipos no barrel público.
- [x] Adicionar teste do barrel e rodar GREEN focado.

### Task 4: Gates, documentação e publicação

**Files:**

- Modify: `docs/superpowers/plans/2026-09-06-homing-split-weaken.md`
- Modify: Obsidian notes linked from `6.1 [AI SYSTEM]`.

- [x] Rodar foco, regressão, typecheck, lint, Prettier, build e diff check,
      registrando contagens reais.
- [ ] Atualizar pesquisa, índice, mapa, gaps, backlog, tarefas e README do
      Obsidian com regra, inferência, invariantes, limites, commit e próxima
      fatia.
- [ ] Fechar plano, commitar e publicar em `origin/release/general`; verificar
      `origin/main` e árvore limpa.
- [ ] Reabrir o backlog para Homing multi-alvo com Dano/Aflição ou scheduler
      local, sem misturar persistência remota especulativa.
