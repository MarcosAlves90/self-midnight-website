# Persistente em Cura contra Dano Incurável — Implementation Plan

> Executar em RED/GREEN/refactor e publicar somente após os gates completos.

**Objetivo:** transportar Incurable das consequências de Dano e exigir
Persistent em todos os caminhos de Healing que as removem.

**Fonte:** `docs/superpowers/specs/2026-09-04-cure-persistent-design.md`

## Tarefas

- [x] **1. Testes RED/GREEN** — Dano Incurável, Cura sem Persistente, Cura com
  Persistente, Área e Ressurreição.
- [x] **2. Ledger de Dano** — preservar a marca em condições e penalidades sem
  mutar entradas.
- [x] **3. Execução de Cura** — filtrar consequências Incuráveis em todos os
  caminhos e liberar somente com Persistent.
- [x] **4. Validação e publicação** — suíte, typecheck, lint, Prettier, diff
  check, build, SDD/Obsidian e push em `origin/release/general`.

## Validation evidence

- 57 testes focados passaram.
- Suíte completa: 144 arquivos e 1030 testes aprovados.
- `npm run type`, `npm run lint`, `npm run build` e `git diff --check` passaram;
  o lint mantém quatro avisos preexistentes fora desta fatia.

## Publication

- Commit funcional: `f80e380`, publicado em `origin/release/general`.
- Commit documental: a publicar após atualizar o ledger do vault.
