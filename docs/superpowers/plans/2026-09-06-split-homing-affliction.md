# Split + Homing + Affliction Implementation Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** permitir retries de Homing para misses de Split + Aflição sem perder
o rank reduzido da parcela.

**Architecture:** fila especializada de Aflição com `effectRank` por alvo,
reutilizando o executor unitário após torná-lo consciente do rank opcional.

**Spec:** `docs/superpowers/specs/2026-09-06-split-homing-affliction-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra; composição agregada é inferência
  explícita do produto.
- `origin/main` permanece intocada; publicar em `origin/release/general`.
- Não implementar Split + Homing + Dano, scheduler global, storage/replay,
  autorização ou UI nesta fatia.
- Escrever testes RED antes do executor novo.

## Task 1: RED da composição

**File:** `src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts`

- [x] Adicionar poder ranged com Split + Homing e duas parcelas.
- [x] Cobrir dois misses, fila, orçamento e `effectRank` `[2, 3]`.
- [x] Cobrir retry hit com ação livre, CD/estágio da parcela e remoção.
- [x] Cobrir retry miss mantendo os alvos e consumindo uma tentativa.
- [x] Cobrir contexto de ação e check trait no request especializado.

## Task 2: Rank efetivo e fila

**Files:** executor unitário de Aflição e fila especializada.

- [x] Validar `effectRank` opcional no request unitário.
- [x] Validar shape, requests, ranks, ator/poder/efeito, targets, lock, turno e
      orçamento.
- [x] Clonar requests e preservar continuidades e sessão.
- [x] Reexecutar Aflição unitária em ação livre com rank da parcela.

## Task 3: Integração e API

**Files:** wrapper Split, barrel e testes públicos.

- [x] Remover a rejeição de Homing e converter somente misses.
- [x] Transportar `effectRank` e contexto de ação por alvo.
- [x] Reexportar criação, execução e tipos da fila.
- [x] Validar foco GREEN e regressão dos wrappers existentes.

## Task 4: Gates e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, Prettier, build e diff
      check.
- [x] Atualizar Obsidian: pesquisa, índice, mapa, gaps, backlog, tarefas,
      README e diário.
- [x] Marcar o plano, commitar e publicar; conferir `origin/main` e árvore
      limpa.
- [x] Reabrir o backlog para Split + Homing + Dano ou scheduler local.

## Fechamento

- Implementação publicada em `c73a568`.
- Obsidian atualizado com a pesquisa, evidências do PDF, cobertura, riscos e
  próxima fatia.
- Próxima fatia selecionada: `Split + Homing + Dano`.
