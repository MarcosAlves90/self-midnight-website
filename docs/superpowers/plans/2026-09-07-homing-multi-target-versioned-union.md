# Homing Multi-target Versioned Union Implementation Plan

> Execute com TDD. A união é uma fronteira versionada de transporte; não
> generalizar os executores de Dano, Aflição e Enfraquecer.

**Goal:** adicionar a união versionada mínima e seus adapters imutáveis sem
quebrar schedules ou eventos legados.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-versioned-union-design.md`

## Task 1: Contract and RED

- [x] Create `src/modules/power-uses/domain/homing-multi-target-schedule.ts`.
- [x] Create its focused test with version/kind rejection, merge/split and
      enqueue/consume cases.
- [x] Export the contract through `src/modules/power-uses/index.ts`.

## Task 2: GREEN and compatibility

- [x] Validate each discriminated entry with its specialized validator.
- [x] Implement immutable merge, split, enqueue and exact due-turn consume.
- [x] Preserve specialized fields and legacy schedule types without adding a
      second source of truth to `EncounterState`.

## Task 3: Gates and closeout

- [x] Run focused tests, typecheck, lint, Prettier, full tests, build and diff
      check.
- [x] Update the Obsidian README, index, coverage, gaps, backlog, tasks and diary
      with the transport-only scope and the remaining runtime migration.
- [x] Commit and push `release/general`, keeping `origin/main` unchanged.

## Result

- Implementation commit: `25a4017`.
- Focused validation: 4 files / 12 tests passed.
- Full validation: 203 files / 2,015 tests passed; typecheck, lint, Prettier,
  production build and `git diff --check` passed.
- The Obsidian closeout records PDF pp. 186, 193 and 195, the transport-only
  scope and the remaining runtime migration boundary.
