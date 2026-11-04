# Homing + Multiattack + Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir retries de Homing com a consequência completa de Enfraquecer para misses de Multiattack.

**Architecture:** Manter a execução inicial em `executePowerMultiattackWithWeaken` e introduzir uma fila especializada de requests completos de Enfraquecer. O retry reutiliza `executePowerAttackWithWeaken` com ação livre, removendo somente o envelope unitário de Homing e mantendo a session/result state.

**Tech Stack:** TypeScript, Vitest, npm scripts, Obsidian Markdown.

**Spec:** `docs/superpowers/specs/2026-09-06-homing-multiattack-weaken-design.md`

## Global Constraints

- Usar o PDF inglês como autoridade para Homing, Multiattack e Weaken; tratar a fila agregada como inferência explícita.
- Alterar apenas a composição Multiattack + Weaken; Split, Dano, Aflição, persistência, UI e autorização ficam fora.
- Preservar compatibilidade estrutural, uma ação padrão inicial, uma tentativa livre por turno e orçamento global de Homing.
- Todo comportamento novo precisa de RED observado antes do código de produção.
- Publicar somente em `origin/release/general`; manter `origin/main` intocada.

---

### Task 1: Expor o contrato especializado em RED

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

**Interfaces:**

- Consumes: `PowerAttackWithWeakenRequest`, `PowerMultiattackWeakenRequest`.
- Produces: testes para `PowerHomingMultiTargetWeakenRequest` e
  `executeHomingMultiTargetPowerAttackWithWeaken`.

- [x] Escrever teste de publicação da fila após miss em dois alvos, preservando
      `traitId`, resistência, rank integral e `attemptsRemaining`.
- [x] Escrever teste de retry selecionando um alvo: ação livre, resistência e
      `WeakenedTrait` aplicados, session atualizada e alvo removido após hit.
- [x] Escrever teste de miss ordinário: uma tentativa consumida, alvo mantido
      e próxima chave de turno publicada.
- [x] Rodar o foco e observar RED por contrato ausente; depois confirmar GREEN
      com 16 testes da composição.

### Task 2: Implementar a fila especializada

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-weaken.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `executePowerAttackWithWeaken`, `validatePowerAttackWithWeakenRequest`, `getNextTurnKey`.
- Produces: `createPowerHomingMultiTargetWeakenRequest` e
  `executeHomingMultiTargetPowerAttackWithWeaken`.

- [x] Implementar validação estrutural da fila, consistência de ator/poder/
      efeito, IDs únicos, Homing configurado e orçamento limitado.
- [x] Implementar construtor que calcula `nextTurnKey` e copia requests de
      forma defensiva.
- [x] Implementar retry com checagem de ator/turno/lock, ação `free`, execução
      unitária de Enfraquecer, consumo global e transição hit/miss.
- [x] Exportar funções e tipos pelo barrel de `power-uses`.
- [x] Rodar os testes focados e confirmar GREEN.

### Task 3: Integrar o wrapper Multiattack + Weaken

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

**Interfaces:**

- Consumes: fila base publicada por `executePowerMultiattack` e requests
  enriquecidos por alvo.
- Produces: `homing?: PowerHomingMultiTargetWeakenRequest` no resultado.

- [x] Remover somente a rejeição de Homing deste wrapper.
- [x] Converter cada miss da fila base em request completo de Enfraquecer,
      preservando modifiers efetivos e dados do alvo.
- [x] Publicar uma fila especializada por uso e manter misses/hits/consequências
      iniciais inalterados.
- [x] Revalidar o cenário focado e adicionar regressão para rejeitar lock
      inválido ou alvo que não esteja pendente.

### Task 4: Gates, documentação e publicação

**Files:**

- Modify: `docs/superpowers/plans/2026-09-06-homing-multiattack-weaken.md`
- Modify: Obsidian notes linked from `6.1 [AI SYSTEM]`.

- [x] Rodar foco, regressão completa, typecheck, lint, Prettier, build e diff
      check, registrando contagens reais: 16 testes da composição + 45 do
      barrel; 198 arquivos/1.962 testes na regressão; lint com 4 avisos
      legados.
- [x] Atualizar pesquisa, índice, mapa, gaps, backlog, tarefas e README do
      Obsidian com fonte, inferência, limites, commit e próxima fatia.
- [x] Fechar este plano, commitar `853ef3a` e publicar em
      `origin/release/general`; `origin/main` permanece intocada.
- [x] Reabrir o backlog: a próxima fatia é Split + Weaken com rank reduzido
      por parcela.
