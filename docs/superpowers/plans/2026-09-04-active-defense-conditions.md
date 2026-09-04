# Active Defense Conditions Implementation Plan

> **For agentic workers:** execute em TDD; não escrever código de produção
> antes de observar os testes vermelhos.

**Goal:** Aplicar `Vulnerable` e `Defenseless` aos valores projetados de
`Aparar` e `Esquiva`.

**Architecture:** `projectCharacterDefenses` consulta somente as condições do
participante recebido, resolve a precedência `indefeso > vulneravel` e aplica
a transformação apenas às duas defesas ativas. Todos os consumidores atuais,
inclusive `createCharacterDefenseTarget` e Toughness/Defensive Roll, continuam
reutilizando essa projeção.

**Spec:** `docs/superpowers/specs/2026-09-04-active-defense-conditions-design.md`

## Task 1: Testes de domínio e integração

- [x] Adicionar regressões para `vulneravel`, `indefeso`, precedência, escopo
      das defesas e imutabilidade.
- [x] Adicionar regressão de `createCharacterDefenseTarget` com sessão.
- [x] Confirmar RED antes da alteração de produção.

## Task 2: Projeção mínima

- [x] Detectar o estado efetivo das condições sem depender da ordem da lista.
- [x] Aplicar redução somente a Aparar/Esquiva.
- [x] Confirmar GREEN nos testes focados: 4 arquivos e 31 testes aprovados.

## Task 3: Validação e documentação

- [ ] Rodar suíte, typecheck, lint, build, Prettier e `git diff --check`.
- [ ] Atualizar o ledger SDD e as notas Obsidian com regra, evidência, commit e
      limites remanescentes.
- [ ] Commitar com Conventional Commits e publicar em `origin/release/general`.
