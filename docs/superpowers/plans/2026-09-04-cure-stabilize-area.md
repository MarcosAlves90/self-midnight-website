# Cura em Área com Estabilizar — Implementation Plan

> Executar na ordem e manter o ciclo RED/GREEN/refactor. Publicar somente após
> os gates de validação.

**Objetivo:** representar a combinação normativa `Area + Stabilize` sem rolagem,
consumindo uma ação e estabilizando todos os Moribundos selecionados.

**Fonte:** `docs/superpowers/specs/2026-09-04-cure-stabilize-area-design.md`

## Tarefas

- [x] **1. Testes RED** — operação automática, preservação, validação e
      dispatcher.
- [x] **2. Executor especializado** — validar extras, alvos e Moribundo;
      remover somente as condições elegíveis.
- [x] **3. Dispatcher de Área** — encaminhar automaticamente apenas quando
      houver `estabilizar` e Moribundo; manter o caminho rolado inalterado.
- [x] **4. API e validação** — exportar contratos, rodar suíte, typecheck,
      lint, Prettier, diff check e build.
- [x] **5. Ledger e publicação** — atualizar SDD/Obsidian e publicar em
      `origin/release/general`, sem tocar `origin/main`.

## Validation evidence

- TDD RED: both focused suites initially failed because the production modules
  did not exist.
- Focused GREEN: 27 tests passed, including the public barrel regression.
- Full suite: 143 test files and 1012 tests passed.
- `npm run type`: passed.
- `npm run lint`: 0 errors and 4 pre-existing warnings in unrelated files.
- `npx prettier --write`: passed.
- `git -c core.whitespace=cr-at-eol diff --check`: passed.
- `npm run build`: passed; 18 routes generated.

## Publication

- Commit funcional: `7094a43` (`feat(cure): support area stabilization`).
- Commit documental: pending.
