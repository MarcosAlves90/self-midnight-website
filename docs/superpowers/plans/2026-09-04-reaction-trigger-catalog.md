# Catálogo de tipos de ocorrência de reação — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. A publicação deve ocorrer somente após a validação final.

**Goal:** centralizar os tipos de ocorrência de reação que a plataforma já
consegue descobrir, sem fechar a extensão narrativa permitida pelo livro.

**Architecture:** um catálogo imutável no módulo de encontro fornece definições
e lookup; o executor de ataque reutiliza a constante `attacked`. Matching e
autorização continuam nos contratos existentes.

**Tech Stack:** TypeScript, Vitest e domínio funcional do encontro.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-catalog-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir lista canônica, metadados, lookup, imutabilidade, tipo desconhecido e
  preservação de triggers customizados.

- [x] **2. Implementar o catálogo**

  Adicionar constantes, definições congeladas, lookup e predicado de tipos;
  exportar pela fachada de `encounter-state`.

- [x] **3. Integrar a fonte de ataque**

  Fazer `executeAttack` usar a constante catalogada de `attacked`, mantendo o
  resultado e os invariantes da fatia anterior.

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

- Commit funcional: `cab7ee2`, publicado em `origin/release/general`.
- Commit documental: pendente.
