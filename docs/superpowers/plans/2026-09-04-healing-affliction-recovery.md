# Healing como recuperação de terceiro grau — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. Publique somente após a validação final.

**Goal:** permitir que uma utilização explícita de Cura/Healing forneça ajuda
externa ao terceiro grau de Aflição.

**Architecture:** operação especializada no módulo de poderes reutiliza o
ledger de condições da Aflição e o consumo de ação de Cura; a Cura genérica de
Dano permanece inalterada.

**Tech Stack:** TypeScript, Vitest, `EncounterState`, `SessionState` e
`ResolutionResult`.

**Spec:** `docs/superpowers/specs/2026-09-04-healing-affliction-recovery-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir sucesso/falha, CD, ação única, estágio inválido, autoajuda, poder
  incorreto e alvo inexistente.

- [x] **2. Compartilhar o contexto de Aflição**

  Reutilizar a identificação da fonte e remoção ordenada sem duplicar a regra
  de terceiro grau.

- [x] **3. Implementar o executor de Healing**

  Validar Cura/Healing e ajuda externa, rolar contra a CD da Aflição, consumir
  a ação e remover somente em sucesso.

- [x] **4. Validar e expor a API**

  Atualizar barrel, testes focados, suíte, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar progresso, backlog, índice, mapa de cobertura e ledgers temáticos
  com fonte, limites, testes e próximo gap.

- [x] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, sem tocar
  em `origin/main`.

## Validation evidence

- `npm test`: 139 arquivos, 991 testes aprovados.
- `npm run type`: aprovado.
- `npm run lint`: 0 erros e 4 avisos preexistentes fora da fatia.
- Prettier, `git diff --check` e `npm run build`: aprovados.

## Publication

- Commit funcional: `f64b0da`, publicado em `origin/release/general`.
- Commit documental: pendente.
