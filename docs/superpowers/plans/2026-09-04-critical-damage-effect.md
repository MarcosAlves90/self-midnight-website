# Critical Damage Effect Implementation Plan

> **For agentic workers:** execute em TDD; observar RED antes da produção.

**Goal:** Aplicar o efeito crítico `increased-effect` ao Dano.

**Architecture:** `executeAttack` calcula o crítico de natural 20 ou Indefeso e
expõe `criticalHit`. O executor de Dano valida a opção explícita e compõe a CD
com +5 somente para ataques críticos.

**Spec:** `docs/superpowers/specs/2026-09-04-critical-damage-effect-design.md`

## Task 1: Testes

- [x] Adicionar regressões de natural 20 confirmado/não confirmado.
- [x] Adicionar regressões de CD crítica e não crítica em Dano.
- [x] Confirmar RED antes da produção.

## Task 2: Implementação

- [x] Expor `criticalHit` no resultado de execução de ataque.
- [x] Validar e aplicar `criticalEffect: "increased-effect"` no fluxo de Dano.
- [ ] Confirmar GREEN nos testes focados.

## Task 3: Validação e documentação

- [ ] Rodar suíte, typecheck, lint, build, Prettier e `git diff --check`.
- [ ] Atualizar ledger SDD e as notas Obsidian.
- [ ] Commitar com Conventional Commits e publicar em `origin/release/general`.
