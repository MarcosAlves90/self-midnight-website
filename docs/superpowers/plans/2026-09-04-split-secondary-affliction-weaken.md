# Split Secondary Effect — Affliction e Weaken — Implementation Plan

> **For agentic workers:** Use TDD: cada task começa com um teste que falha, implementa o mínimo e termina com validação publicada.

**Goal:** Fazer `Split Affliction` e `Split Weaken` preservarem a graduação por alvo ao agendar `Secondary Effect`.

**Architecture:** Requests secundários aceitam `effectRank` opcional; os dois compositores criam agendas discriminadas e o scheduler comum continua responsável por timing e consumo.

**Spec:** `docs/superpowers/specs/2026-09-04-split-secondary-affliction-weaken-design.md`

## Constraints

- Usar o PDF primário em inglês, Cap. 6, pp. 195–196.
- Não quebrar requests antigos nem remover arrays públicos.
- Publicar cada task funcional em `origin/release/general`.
- `origin/main` permanece intocada.

## Task 1: Transportar a graduação nos executores secundários

**Files:**

- Modify: `src/modules/power-uses/domain/execute-secondary-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-secondary-power-attack-weaken.ts`
- Modify: testes correspondentes

- [x] Escrever teste de RED para `effectRank` reduzir a CD e manter request legado válido.
- [x] Implementar validação opcional e encaminhamento ao contexto.
- [x] Rodar testes focados, typecheck e commit.

## Task 2: Compor Split Affliction com Secondary Effect

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts`

- [x] Escrever teste de schedule por hit, rank por alvo e miss independente.
- [x] Implementar request secundária, `effectRank` e projeção de schedule.
- [x] Rodar teste focado e publicar.

## Task 3: Compor Split Weaken com Secondary Effect

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

- [x] Escrever teste de schedule por hit, rank por alvo e miss independente.
- [x] Implementar request secundária, `effectRank` e projeção de schedule.
- [x] Rodar teste focado e publicar.

## Task 4: Gate e documentação

- [x] Rodar suíte completa, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, índice, mapa, gaps, backlog e diário.
- [x] Marcar este plano concluído e publicar documentação.
