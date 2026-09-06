# Homing + Multiattack + Damage Implementation Plan

> **For agentic workers:** execute task-by-task with RED/GREEN evidence.

**Goal:** permitir retries de Homing para misses de Multiattack + Dano,
reutilizando o executor unitário e preservando estado por alvo.

**Architecture:** criar uma fila especializada de Dano, sem generalizar a fila
de Weaken prematuramente; integrar o wrapper existente e expor o contrato pelo
barrel público.

**Spec:** `docs/superpowers/specs/2026-09-06-homing-multiattack-damage-design.md`

## Constraints

- PDF inglês como fonte normativa; fila agregada é inferência de produto.
- `origin/main` permanece intocada; publicar apenas em `origin/release/general`.
- Não implementar Split + Dano, Aflição, scheduler global, storage/replay,
  autorização ou UI nesta fatia.
- Produzir RED antes do código de produção para o contrato novo.

## Task 1: RED do wrapper

**Files:** `src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts`

- [x] Adicionar poder ranged com Multiattack e duas aplicações de Homing.
- [x] Testar dois misses, fila, orçamento, targets e modifiers efetivos.
- [x] Testar retry hit com ação livre, resistência/consequência e remoção.
- [x] Testar retry miss mantendo o alvo e consumindo uma tentativa.
- [x] Rodar foco e observar a rejeição atual.

## Task 2: Fila especializada

**File:** `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-damage.ts`

- [x] Validar shape, requests, actor/power/effect consistentes, targets únicos,
      lock, turno e orçamento.
- [x] Clonar requests defensivamente e preservar Damage/Secondary/critical data.
- [x] Reexecutar o executor unitário em ação livre, com hit/miss e sessão.

## Task 3: Integração e API

**Files:** wrapper Multiattack, barrel e testes públicos.

- [x] Remover a rejeição específica de Homing e converter somente misses.
- [x] Preservar action/check context e modifiers efetivos no request.
- [x] Reexportar criação, execução e tipos da fila especializada.
- [x] Validar foco GREEN e regressão dos wrappers existentes.

## Task 4: Gates, documentação e publicação

- [x] Rodar foco, regressão, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian: pesquisa, índice, mapa, gaps, backlog, tarefas,
      README e diário.
- [x] Marcar este plano, commitar e publicar em `origin/release/general`;
      verificar `origin/main` e árvore limpa.
- [x] Reabrir o backlog para Homing + Multiattack + Aflição ou scheduler local.

## Fechamento

- Implementação publicada em `f842f27`.
- Documentação do vault Obsidian atualizada com a pesquisa, cobertura, gap,
  backlog, tarefas, README e diário.
- Próxima fatia selecionada: `Homing + Multiattack + Aflição`.
