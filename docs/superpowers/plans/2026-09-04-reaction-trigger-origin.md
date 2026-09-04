# Origem técnica da ocorrência de reação — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. A publicação deve ocorrer somente após a validação final.

**Goal:** preservar a origem participante das ocorrências de ataque, dano e
contato sem quebrar triggers legados.

**Architecture:** `EncounterReactionTrigger` recebe campo opcional de origem; o
reducer valida/preserva, o preflight compara quando fornecido e os três
produtores existentes encaminham a origem.

**Tech Stack:** TypeScript, Vitest e reducer funcional do encontro.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-origin-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir preservação, origem inexistente, divergência antes do roller e
  compatibilidade com request legado sem origem.

- [x] **2. Estender o contrato do trigger**

  Adicionar `sourceParticipantId` opcional, validar no reducer e comparar no
  preflight sem exigir migração de estados antigos.

- [x] **3. Integrar produtores**

  Preencher a origem em ataque, dano e contato, mantendo alvo e orçamento
  existentes.

- [x] **4. Validar a fatia**

  Executar testes focados, suíte completa, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar progresso, backlog, índice, mapa de cobertura e os cinco ledgers
  temáticos com fonte, limites e próximo gap.

- [ ] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, mantendo
  `origin/main` intacta.

## Validation evidence

- RED: as expectativas de origem, validação de fonte inexistente e divergência
  falharam antes da implementação.
- GREEN: testes focados passaram com 106 testes.
- Suíte completa: 138 arquivos e 978 testes aprovados.
- `npm run type`, lint sem erros (4 avisos preexistentes), Prettier,
  `git -c core.whitespace=cr-at-eol diff --check` e `npm run build` aprovados.

## Publication

- Commit funcional: `72498bf`, publicado em `origin/release/general`.
- Commit documental: pendente.
