# Retentativa temporal de Healing para Aflição — Implementation Plan

> **For agentic workers:** execute cada tarefa na ordem e mantenha o ciclo
> RED/GREEN/refactor. Publique somente após a validação final.

**Goal:** permitir nova tentativa temporal do Healing usado para recuperar
Aflição de terceiro grau.

**Architecture:** adicionar um wrapper fino ao executor especializado,
reutilizando suas validações, rolagem, consumo de ação e remoção por fonte.

**Fonte:** `docs/superpowers/specs/2026-09-04-affliction-healing-timed-retry-design.md`

## Tarefas

- [x] **1. Escrever testes RED**

  Cobrir sucesso/falha após um minuto, falta de falha anterior, tempo
  insuficiente, turno não avançado e identidade incompatível da Aflição.

- [x] **2. Validar vínculo da retentativa**

  Exigir a falha especializada, o mesmo encontro em turno posterior e a mesma
  Cura/Aflição, ator e alvo antes do roller.

- [x] **3. Delegar a operação especializada**

  Reutilizar `executePowerCureAfflictionRecovery` sem duplicar CD, fonte ou
  remoção de condições.

- [x] **4. Validar e expor a API**

  Exportar tipos e executor; rodar suíte, typecheck, lint, Prettier, diff check
  e build.

- [x] **5. Registrar e publicar**

  Atualizar SDD/Obsidian, fazer commit funcional e push em
  `origin/release/general`, sem tocar `origin/main`.

## Validation evidence

- Focused TDD: 6 tests passed in `execute-power-cure-affliction-timed-retry.test.ts`.
- Full suite: 141 test files and 1003 tests passed.
- `npm run type`: passed.
- `npm run lint`: 0 errors and 4 pre-existing warnings in unrelated files.
- `npx prettier --write`: passed.
- `git -c core.whitespace=cr-at-eol diff --check`: passed.
- `npm run build`: passed; 18 routes generated.

## Publication

- Commit funcional: `616e664` (`feat(affliction): allow timed healing retry`).
- Commit documental: pending.
