# Compatibilidade de descritores em Cura Restaurativa — Implementation Plan

> Executar em RED/GREEN/refactor e publicar somente após os gates completos.

**Objetivo:** transportar os descritores de Enfraquecer e exigir interseção
compatível em Restorative sem quebrar ledgers legados.

**Fonte:** `docs/superpowers/specs/2026-09-04-cure-restorative-descriptors-design.md`

## Tarefas

- [x] **1. Testes RED** — compatibilidade, normalização, incompatibilidade e
      preservação da ação.
- [x] **2. Ledger e produtor** — validar/capturar descritores sem mutar o poder.
- [x] **3. Executor** — aplicar a política de legado, conjuntos vazios e
      interseção normalizada.
- [x] **4. Validação e publicação** — suíte, typecheck, lint, Prettier, diff
  check, build, SDD/Obsidian e push em `origin/release/general`.

## Validation evidence

- Suíte completa: 144 arquivos, 1025 testes aprovados.
- Typecheck, lint, Prettier, `git -c core.whitespace=cr-at-eol diff --check` e
  build aprovados; lint mantém quatro avisos preexistentes fora da fatia.
- SDD atualizado e ledger publicado na base Obsidian `6.1 [AI SYSTEM]`.

## Publication

- Commit funcional: `25466af` (`feat(cure): match restorative descriptors`).
- Commit documental: pendente.
