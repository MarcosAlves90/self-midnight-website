# SDD Progress — encounter-session turn

## Scope

- Spec: `docs/superpowers/specs/2026-09-03-encounter-session-turn-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-encounter-session-turn.md`
- Goal: compose encounter turn advancement with session fatigue and round durations.

## Tasks

- [x] Define public contract and invariants.
- [x] Add red tests for next-turn fatigue, round duration boundary, partial session, and immutability.
- [x] Compose existing encounter/session aggregate operations.
- [x] Add public barrel regression.
- [x] Run focused tests, full suite, typecheck, lint, Prettier, build, and diff check.
- [ ] Update Obsidian and publish documentation ledger.

## Evidence

- Focused: 2 files, 5 tests passed.
- Full suite: 101 files, 642 tests passed.
- `npm run type`: passed.
- `npm run lint`: passed with 0 errors and existing warnings.
- Prettier check: passed.
- `npm run build`: passed; Next.js compiled and generated the application routes.
- `git diff --check`: passed.

## Implementation

- `advanceEncounterTurn` delegates encounter ordering/budgets to `applyEncounterEvent`.
- It applies pending fatigue only when the new active participant has session state and is starting their next turn.
- It delegates round-based condition/modifier durations to `advanceSessionDurations` only when the initiative order wraps.
- Inputs remain immutable and partial session state does not block encounter progression.

## Commits

- `c193455 feat(encounter): sync turn and session state`

## Closure

- Implementation is ready to publish on `origin/release/general` after the documentation commit.
- `origin/main` must remain unchanged at `3a1390c992f8b44f0ef260e345c28302bc596123`.
