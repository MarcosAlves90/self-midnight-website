# Defenseless Attack Resolution Implementation Plan

> **For agentic workers:** execute em TDD; observar RED antes de escrever a
> implementação de produção.

**Goal:** Resolver ataques de rotina e ataques normais críticos contra alvos
Indefesos.

**Architecture:** `createCharacterDefenseTarget` emite uma marca semântica
somente quando Aparar/Esquiva foram derivados de `indefeso`. Um resolver novo
valida essa marca, delega a rolagem normal a `resolveAttack` e usa d20 10 no
modo rotina; `executeAttack` consome a ação depois da resolução e preserva o
resultado base.

**Spec:** `docs/superpowers/specs/2026-09-04-defenseless-attack-resolution-design.md`

## Task 1: Contratos e testes

- [x] Adicionar tipo de alvo defenseless e testes de marcação no factory.
- [x] Adicionar testes de rotina, normal crítico, falha e rejeição.
- [x] Confirmar RED antes da implementação.

## Task 2: Resolução

- [x] Exigir `defenseless: true` e modo válido.
- [x] Reutilizar `resolveAttack` com d20 10 na rotina.
- [x] Marcar somente acertos normais contra Indefeso como críticos.
- [x] Integrar os modos ao executor de ação preservando o resultado base.
- [x] Confirmar GREEN nos testes focados: 3 arquivos e 16 testes aprovados.

## Task 3: Validação e documentação

- [x] Rodar suíte, typecheck, lint, build, Prettier e `git diff --check`.
- [x] Atualizar ledger SDD e as notas Obsidian.
- [x] Commitar com Conventional Commits e publicar em `origin/release/general`.
