# Plano: identidade durável para lock break de Homing

> Execução TDD da fatia definida em
> `docs/superpowers/specs/2026-09-07-homing-lock-break-occurrence-design.md`.

## 1. RED — contrato e remoção exata

- Adicionar testes para duas ocorrências com o mesmo `scheduleId` e
  `occurrenceId` distintos.
- Adicionar teste de observação que remove somente a ocorrência indicada.
- Adicionar testes de compatibilidade para schedule legado e observação sem
  `occurrenceId`.
- Rodar os focos e registrar as falhas esperadas.

## 2. GREEN — identidade nos schedules e no lock break

- Permitir `occurrenceId` distinto nos quatro schedules Homing, preservando o
  fallback legado.
- Estender a observação e o helper de matching sem quebrar
  `getHomingLockBreakScheduleIds`.
- Fazer as quatro funções de break comparar a ocorrência exata quando ela for
  fornecida.

## 3. GREEN — continuidade do retry

- Transportar `id` e `occurrenceId` no agrupamento do
  `advanceEncounterTurn`.
- Preservar ambos ao criar o schedule do próximo retry, incluindo Homing
  unitário e os três caminhos multi-alvo.
- Cobrir um retry de Affliction persistido que mantém a identidade.

## 4. Verificação e documentação

- Rodar foco, regressão de `power-uses`, `encounter-state` e
  `encounter-session-state`, suíte completa, typecheck, lint, Prettier, build e
  diff check.
- Atualizar o Obsidian com fonte PDF, evidência, limites, contagens e commit.
- Atualizar README, índice, mapa, gaps, backlog, tarefas e diário.
- Commitar e publicar somente `release/general`; confirmar `origin/main`.
