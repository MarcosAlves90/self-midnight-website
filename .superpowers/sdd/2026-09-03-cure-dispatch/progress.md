# SDD Progress — Cure Dispatch

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-dispatch-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-dispatch.md`  
**Status:** complete

## Decision

`executePowerCureUse` is a thin public orchestration boundary. It routes only a current Moribundo target with the selected `estabilizar` extra to `executePowerCureStabilize`; every other request delegates to `executePowerCure`. The result has an explicit `kind` discriminator so automatic success is not confused with a rolled resolution.

## TDD evidence

- RED: the focused tests failed because the dispatcher and barrel export did not exist.
- GREEN: focused command passed with 2 test files and 17 tests.
- Regression: full suite passed with 110 test files and 719 tests.

## Implementation evidence

- Reused the effect-aware `hasPowerCureStabilizeExtra` predicate instead of duplicating modifier semantics.
- Automatic selection reads only the target's current persisted `moribundo` condition.
- Automatic results are `kind: "automatic-stabilization"`; no roller is invoked or synthesized.
- All fallback results are `kind: "rolled"` and preserve `executePowerCure` behavior, including Energizante and Ressurreição.
- Inputs remain immutable because the dispatcher only delegates to immutable domain operations.

## Verification gate

- `npm test`: passed — 110 files, 719 tests.
- `npm run type`: passed.
- `npm run lint`: passed with 0 errors and 4 pre-existing warnings.
- Prettier check for implementation, tests, spec, and plan: passed.
- `npm run build`: passed — Next.js production build completed.
- `git diff --check`: passed.

## Documentation

Updated the Obsidian notes `02 Mapa De Cobertura Atual`, `04 Gaps - Combate, Condições e Recursos De Sessão`, `10 Backlog Priorizado - Plataforma M&M`, and `Diário - 2026-09-02 - Investigação M&M` with the dispatcher boundary, result discriminant, evidence, and remaining targeting/infrastructure gaps.

## Publication

- Functional commit: `2128e80` — `feat(power-uses): route cure stabilization`.
- Documentation commit: `f974ded` — `docs: publish cure dispatch ledger`.
- Publication record: `f974ded` is the pushed commit containing this ledger.
- Target branch: `release/general`; `origin/main` remains untouched.

## Remaining gaps

Area, À Distância, Empático, Persistente, Ressurreição retry authorization, history, persistence/synchronization, authorization policy, and UI remain outside this slice.
