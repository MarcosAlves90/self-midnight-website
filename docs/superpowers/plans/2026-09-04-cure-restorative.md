# Cura Restauradora contra Enfraquecer — Implementation Plan

> Executar em RED/GREEN/refactor e publicar somente após os gates completos.

**Objetivo:** permitir que Healing com Restorative reverta pontos de Weaken,
respeitando Incurable/Persistent.

**Fonte:** `docs/superpowers/specs/2026-09-04-cure-restorative-design.md`

## Tarefas

- [x] **1. Testes RED** — restauração parcial/total, limite por rank,
      Incurable/Persistent, validação e ação.
- [x] **2. Ledger de origem** — preservar a marca Incurable e adicionar remoção
      explícita de traço enfraquecido.
- [x] **3. Executor Restorative** — validar poder, alvo e traço; reduzir ou
      remover pontos sem mutação parcial.
- [x] **4. Catálogo/API** — expor Restorative/Persistent quando aplicável,
      contratos no barrel e regressões públicas.
- [x] **5. Validação e publicação** — suíte, typecheck, lint, Prettier, diff
  check, build, SDD/Obsidian e push em `origin/release/general`.

## Validation evidence

- Suíte completa: 144 arquivos, 1019 testes aprovados.
- Typecheck, lint, Prettier, `git -c core.whitespace=cr-at-eol diff --check` e
  build aprovados; lint mantém quatro avisos preexistentes fora da fatia.
- SDD atualizado e ledger publicado na base Obsidian `6.1 [AI SYSTEM]`.

## Publication

- Commit funcional: `2e21f46` (`feat(cure): restore weakened traits`).
- Commit documental: pendente.
