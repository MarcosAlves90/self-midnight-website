# Homing + Multiattack + Affliction Implementation Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** permitir retries de Homing para misses de Multiattack + Aflição,
reutilizando o executor unitário e preservando os estágios por alvo.

**Architecture:** fila especializada de Aflição; não generalizar filas de Dano
ou Enfraquecer enquanto os contratos carregam consequências diferentes.

**Spec:** `docs/superpowers/specs/2026-09-06-homing-multiattack-affliction-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra; composição agregada é inferência
  explícita do produto.
- `origin/main` permanece intocada; publicar em `origin/release/general`.
- Não implementar Split + Homing + Aflição, scheduler global, storage/replay,
  autorização ou UI nesta fatia.
- Escrever testes RED antes do executor novo.

## Task 1: RED da composição

**File:** `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`

- [x] Adicionar poder ranged com Multiattack + Homing e duas aplicações.
- [x] Cobrir dois misses, fila, orçamento, targets e modifiers efetivos.
- [x] Cobrir retry hit com ação livre, resistência/estágio e remoção.
- [x] Cobrir retry miss mantendo o alvo e consumindo uma tentativa.
- [x] Rodar foco e observar o contrato ausente/rejeição atual.

## Task 2: Fila especializada

**File:** `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-affliction.ts`

- [x] Validar shape, requests, ator/poder/efeito, targets únicos, lock, turno e
      orçamento.
- [x] Clonar requests e preservar resistência, estágios, alvo e contexto.
- [x] Reexecutar Aflição unitária em ação livre e devolver sessão/agendas.

## Task 3: Integração e API

**Files:** wrapper Multiattack, barrel e testes públicos.

- [x] Remover a rejeição de Homing e converter somente misses.
- [x] Preservar contexto de ação e modifiers efetivos no request.
- [x] Reexportar criação, execução e tipos da fila.
- [x] Validar foco GREEN e regressão dos wrappers existentes.

## Task 4: Gates e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, Prettier, build e diff
      check.
- [x] Atualizar Obsidian: pesquisa, índice, mapa, gaps, backlog, tarefas,
      README e diário.
- [x] Marcar o plano, commitar e publicar; conferir `origin/main` e árvore
      limpa.
- [x] Reabrir o backlog para Split + Homing + Aflição ou scheduler local.

## Fechamento

- Implementação publicada em `f544127`.
- Obsidian atualizado com pesquisa, cobertura, gaps, backlog, tarefas, README,
  diário e links das composições relacionadas.
- Próxima fatia selecionada: `Split + Homing + Aflição`.
