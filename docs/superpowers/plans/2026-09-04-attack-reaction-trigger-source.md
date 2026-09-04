# Ataque como fonte de ocorrência de reação — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. A publicação deve ocorrer somente após a validação final.

**Goal:** fazer o fluxo de ataque emitir automaticamente a ocorrência técnica
`attacked`, habilitando reações posteriores sem um evento manual separado.

**Architecture:** `executeAttack` cria a ocorrência a partir de um id de
correlação opcional, aplica o evento existente antes da resolução e expõe o
payload emitido. O wrapper de poderes apenas encaminha o campo.

**Tech Stack:** TypeScript, Vitest, reducer funcional do encontro e executores
de combate.

**Spec:** `docs/superpowers/specs/2026-09-04-attack-reaction-trigger-source-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir emissão em hit/miss, associação ao alvo, imutabilidade, falha de id
  duplicado antes do roller e encaminhamento no executor de poderes.

- [x] **2. Implementar o executor comum**

  Adicionar validação do id, evento `record-reaction-trigger` antes da rolagem,
  retorno de `emittedReactionTrigger` e preservação da ação consumida.

- [x] **3. Encaminhar pelo wrapper de poderes**

  Adicionar `reactionTriggerId` ao `PowerAttackRule`, validar propriedade
  opcional e encaminhar sem duplicar lógica.

- [x] **4. Validar a fatia**

  Executar testes focados, suíte completa, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar o progresso, o backlog, o índice, o mapa de cobertura e os cinco
  ledgers temáticos com evidência, limites e próximo gap.

- [x] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, mantendo
  `origin/main` intacta.

## Publication

- Commit funcional: `c7bc8a8`, publicado em `origin/release/general`.
- Commit documental: pendente.
