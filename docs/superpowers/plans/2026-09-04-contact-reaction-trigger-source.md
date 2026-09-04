# Contato como fonte de ocorrência de reação — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. A publicação deve ocorrer somente após a validação final.

**Goal:** registrar `touched` quando um fluxo de contato já estabelecido
informa origem, alvo e id de correlação.

**Architecture:** um produtor puro em `combat-actions` valida os participantes e
reutiliza `record-reaction-trigger`; nenhuma jogada de toque ou consumo de
ação é inventada nesta fatia.

**Tech Stack:** TypeScript, Vitest e reducer funcional do encontro.

**Spec:** `docs/superpowers/specs/2026-09-04-contact-reaction-trigger-source-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir registro, payload, validação de origem/alvo/id, duplicidade,
  encontro não iniciado, imutabilidade e preservação do orçamento.

- [x] **2. Implementar produtor puro**

  Criar `recordContactOccurrence`, validar antes de aplicar o evento e exportar
  a API pela fachada de `combat-actions`.

- [x] **3. Integrar o catálogo**

  Usar `TOUCHED_REACTION_TRIGGER_KIND` para que o produtor e os consumidores
  compartilhem o vocabulário canônico.

- [x] **4. Validar a fatia**

  Executar testes focados, suíte completa, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar progresso, backlog, índice, mapa de cobertura e os cinco ledgers
  temáticos com fonte, limites e próximo gap.

- [x] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, mantendo
  `origin/main` intacta.

## Publication

- Commit funcional: `873f75c`, publicado em `origin/release/general`.
- Commit documental: pendente.
