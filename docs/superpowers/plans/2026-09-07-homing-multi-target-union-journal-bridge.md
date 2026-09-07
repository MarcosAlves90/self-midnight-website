# Homing Multi-target Union Journal Bridge Implementation Plan

> Executar com TDD. O bridge deve reutilizar os reducers especializados e não
> introduzir estado duplicado.

**Goal:** aceitar eventos versionados da união no reducer/journal mantendo os
três estados legados como fonte operacional.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-union-journal-bridge-design.md`

## Task 1: RED and event contract

- [x] Add the three union event variants to `EncounterEvent`.
- [x] Add reducer/journal tests for replace, enqueue and consume/replay.
- [x] Run focused tests and confirm the event variants are not implemented.

## Task 2: GREEN bridge

- [x] Validate the versioned union and dispatch by kind to existing specialized
  events.
- [x] Preserve participant validation, replacement, exact consumption and
  immutability.
- [x] Keep legacy events behavior unchanged.

## Task 3: Gates and closeout

- [x] Run focused tests, typecheck, lint, Prettier, full tests, build and diff
  check.
- [x] Update Obsidian with the bridge boundary and remaining advance-turn
  migration.
- [x] Commit and push `release/general`, keeping `origin/main` unchanged.

## Result

- Implementation commit: `87ba463`.
- Focused validation: 77 state/journal tests passed.
- Full validation: 203 files / 2,017 tests passed; typecheck, lint, Prettier,
  production build and `git diff --check` passed.
- The bridge keeps legacy schedule fields as the operational source and records
  runtime advance-turn migration as the next slice.
