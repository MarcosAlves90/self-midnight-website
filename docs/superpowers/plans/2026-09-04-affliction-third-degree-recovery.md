# Recuperação do terceiro grau de Aflição — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. Publique somente após a validação final.

**Goal:** oferecer as saídas de tempo e Treatment previstas para o terceiro
grau de Aflição sem misturar Cura ou relógio global.

**Architecture:** novo executor puro no módulo de poderes reutiliza a seleção
de condições da Aflição e a resolução de perícia existente; remoções passam
por `SessionEvent`.

**Tech Stack:** TypeScript, Vitest, `SessionState`, resolução de perícias.

**Spec:** `docs/superpowers/specs/2026-09-04-affliction-third-degree-recovery-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir tempo suficiente/insuficiente, Treatment com sucesso/falha, CD,
  estágio inválido, auto-Tratamento e validações sem rolagem.

- [x] **2. Implementar recuperação por tempo**

  Exigir terceiro grau, aceitar minutos explícitos e remover condições
  relacionadas apenas ao atingir um minuto.

- [x] **3. Implementar recuperação por Treatment**

  Exigir ajuda externa, derivar CD `10 + rank`, reutilizar `Tratamento` e
  remover a Aflição somente após sucesso.

- [x] **4. Validar e expor a API**

  Atualizar barrel, testes focados, suíte, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar SDD e Obsidian**

  Atualizar progresso, backlog, índice, mapa de cobertura e os ledgers temáticos
  com fonte, limites, testes e próximo gap.

- [x] **6. Commit e push**

  Usar Conventional Commit e publicar em `origin/release/general`, sem tocar
  em `origin/main`.

## Validation evidence

- RED: cinco casos falharam antes da implementação porque o executor ainda não
  existia.
- GREEN: os testes focados passaram com 52 testes.
- Suíte completa: 138 arquivos e 983 testes aprovados.
- `npm run type`, lint sem erros (4 avisos preexistentes), Prettier,
  `git -c core.whitespace=cr-at-eol diff --check` e `npm run build` aprovados.

## Publication

- Commit funcional: `22a7233`, publicado em `origin/release/general`.
- Commit documental: `26d8dea`, publicado em `origin/release/general`.
