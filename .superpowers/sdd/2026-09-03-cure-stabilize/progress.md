# SDD Progress — Cure Stabilize

**Date:** 2026-09-03  
**Spec:** `docs/superpowers/specs/2026-09-03-cure-stabilize-design.md`  
**Plan:** `docs/superpowers/plans/2026-09-03-cure-stabilize.md`  
**Status:** complete

## Decision

`Estabilizar` is modeled as a dedicated `executePowerCureStabilize` operation. It is an automatic success rule, so the contract intentionally has no roller and does not fabricate a `ResolutionResult` or roll-history entry. The generic `executePowerCure` remains responsible for ordinary Cure, Energizante, and Ressurreição checks.

## TDD evidence

- RED: the focused suite initially failed because the modifier and operation were absent; the action-exhaustion fixture also needed the actor participant before it could reach the intended assertion.
- GREEN: focused command passed with 2 test files and 17 tests.
- Regression: full suite passed with 109 test files and 714 tests.

## Implementation evidence

- Added `estabilizar` to `EFFECT_SPECIFIC_EXTRAS` with `appliesTo: ["cura"]`.
- Added and exported `executePowerCureStabilize` and its request/result types.
- Validates effect identity, selected modifier, participants, Moribundo target, and action balance before emitting the event.
- Consumes one declared encounter action and emits exactly one `remove-condition` for the selected Moribundo instance.
- Preserves other conditions and input immutability.

## Verification gate

- `npm test`: passed — 109 files, 714 tests.
- `npm run type`: passed.
- `npm run lint`: passed with 0 errors and 4 pre-existing warnings.
- Prettier check for implementation, tests, spec, and plan: passed.
- `npm run build`: passed — Next.js production build completed.
- `git diff --check`: passed.

## Documentation

Updated the Obsidian notes `02 Mapa De Cobertura Atual`, `04 Gaps - Combate, Condições e Recursos De Sessão`, `10 Backlog Priorizado - Plataforma M&M`, and `Diário - 2026-09-02 - Investigação M&M` with the source rule, implementation boundary, invariants, and remaining gaps.

## Publication

- Functional commit: `7d8ff25` — `feat(power-uses): add automatic cure stabilization`.
- Documentation commit: `cb7632c` — `docs: publish cure stabilization ledger`.
- Publication record: `cb7632c` is the pushed commit containing this ledger.
- Target branch: `release/general`; `origin/main` remains untouched.

## Remaining gaps

Automatic routing from the generic Cure executor, Area, À Distância, Empático, Persistente, retry authorization, history, persistence/synchronization, authorization, and UI remain outside this slice.
