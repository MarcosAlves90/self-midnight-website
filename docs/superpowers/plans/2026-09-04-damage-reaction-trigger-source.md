# Dano como fonte de ocorrência de reação — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. A publicação deve ocorrer somente após a validação final.

**Goal:** produzir `damaged` no fluxo operacional de ataque com resistência,
depois que a resistência falhar.

**Architecture:** o wrapper de dano reaproveita `record-reaction-trigger`,
mantém o estado de encontro retornado pelo ataque e só adiciona a ocorrência
quando a resolução comprova falha de resistência.

**Tech Stack:** TypeScript, Vitest, reducer funcional de encontro e wrapper de
poderes/dano.

**Spec:** `docs/superpowers/specs/2026-09-04-damage-reaction-trigger-source-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir hit com resistência falha, miss, resistência, imutabilidade, id vazio,
  duplicidade e payload retornado.

- [x] **2. Integrar o produtor de dano**

  Adicionar o id opcional, validar antes dos rollers, registrar `damaged` apenas
  após falha de resistência e expor o encontro/trigger no resultado.

- [x] **3. Preservar contratos existentes**

  Garantir que a sessão, as consequências, o check de Moribundo e a emissão de
  `attacked` continuem sem duplicação ou alteração de ordem.

- [x] **4. Validar a fatia**

  Executar testes focados, suíte completa, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar progresso, backlog, índice, mapa de cobertura e os cinco ledgers
  temáticos com a fonte, limites e próximo gap.

- [x] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, mantendo
  `origin/main` intacta.

## Publication

- Commit funcional: `711f66e`, publicado em `origin/release/general`.
- Commit documental: pendente.
