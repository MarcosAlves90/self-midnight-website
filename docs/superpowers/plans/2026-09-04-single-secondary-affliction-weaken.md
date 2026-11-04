# Single-target Secondary Effect — Affliction e Weaken — Implementation Plan

> **For agentic workers:** Use TDD: teste vermelho, implementação mínima, teste verde e publicação por task.

**Goal:** Expor e agendar `Secondary Effect` nos ataques unitários de `Affliction` e `Weaken`.

**Architecture:** Cada compositor cria o request secundário somente após hit, preserva seu pipeline atual e projeta uma entrada do ledger comum. Homing reutiliza o compositor e não recebe regra paralela.

**Spec:** `docs/superpowers/specs/2026-09-04-single-secondary-affliction-weaken-design.md`

## Constraints

- Fonte primária: PDF em inglês, Cap. 6, p. 196.
- Nenhuma ação ou ataque adicional para a aplicação atrasada.
- Requests e campos antigos permanecem compatíveis.
- Publicar cada task em `origin/release/general`; manter `origin/main` intocada.

## Task 1: Affliction unitária

- [x] Escrever RED para hit, miss, ausência do extra e schedule.
- [x] Implementar request `SecondaryAfflictionRequest` e schedule no resultado.
- [x] Cobrir Homing que acerta e publicar (`2349846`).

## Task 2: Weaken unitário

- [x] Escrever RED para hit, miss, ausência do extra e schedule.
- [x] Implementar request `SecondaryWeakenRequest` e schedule no resultado.
- [x] Cobrir Homing que acerta e publicar (`810691d`).

## Task 3: Gate e documentação

- [x] Rodar suíte completa, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, índice, mapa, gaps, backlog e diário.
- [x] Marcar este plano concluído e publicar documentação.
