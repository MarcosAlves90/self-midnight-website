# Single-target Secondary Effect — Damage Schedule — Implementation Plan

> **For agentic workers:** Use TDD: teste vermelho, implementação mínima, teste verde e publicação.

**Goal:** Projetar `secondaryEffectSchedule` no resultado unitário de Damage, inclusive no retry Homing.

**Architecture:** Reutilizar `createSecondaryEffectSchedule` sobre a request secundária já existente, sem alterar a resolução inicial.

**Spec:** `docs/superpowers/specs/2026-09-04-single-secondary-damage-schedule-design.md`

## Task 1

- [x] Escrever RED para hit, miss e Homing que acerta.
- [x] Adicionar o campo e criar a projeção no caminho de hit.
- [x] Rodar testes focados, typecheck e publicar (`768cc33`).

## Task 2

- [x] Rodar suíte completa, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, marcar o plano e publicar documentação.
