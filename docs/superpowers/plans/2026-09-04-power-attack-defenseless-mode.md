# Power Attack Defenseless Mode Implementation Plan

> **For agentic workers:** execute em TDD; observar RED antes da produção.

**Goal:** Encaminhar o modo Indefeso através de `executePowerAttack`.

**Architecture:** `PowerAttackRule` recebe um campo opcional tipado; o wrapper
monta o mesmo request de ataque e passa o campo somente quando declarado para
`executeAttack`, que concentra a regra especial.

**Spec:** `docs/superpowers/specs/2026-09-04-power-attack-defenseless-mode-design.md`

## Task 1: Teste de contrato

- [x] Adicionar regressão de poder em modo rotina e compatibilidade legada.
- [x] Confirmar RED antes da produção.

## Task 2: Delegação

- [x] Tipar e validar `defenselessMode` na regra do poder.
- [x] Encaminhar o modo sem duplicar a resolução.
- [x] Confirmar GREEN nos testes focados: 1 arquivo e 5 testes aprovados.

## Task 3: Validação e documentação

- [ ] Rodar suíte, typecheck, lint, build, Prettier e `git diff --check`.
- [ ] Atualizar ledger SDD e as notas Obsidian.
- [ ] Commitar com Conventional Commits e publicar em `origin/release/general`.
