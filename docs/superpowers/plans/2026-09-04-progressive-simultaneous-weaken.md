# Progressive Simultaneous Weaken Implementation Plan

> **For agentic workers:** Follow TDD: write the failing contract tests, observe the expected failure, then implement the smallest change and re-run the focused suite.

**Goal:** Add one-save grouped maintenance for active `Progressive + Simultaneous Weaken` ledgers and expose it through the explicit turn scheduler.

**Architecture:** Keep single-trait Progressive behavior stable. Add a focused grouped executor that reuses the existing Weaken resistance/loss helpers, then add a separate scheduler option/result collection so the grouped operation cannot be mistaken for several independent saves.

**Spec:** `docs/superpowers/specs/2026-09-04-progressive-simultaneous-weaken-design.md`

## Global constraints

- Use the supplied English PDF, Chapter 6, printed p. 187, as the rule authority.
- Keep the affected trait set explicit; do not infer it from a sheet or object.
- Validate all ledgers before rolling or consuming temporary modifiers.
- Publish only to `origin/release/general`; leave `origin/main` untouched.

## Task 1: Add RED tests

Files:

- Create `src/modules/power-uses/domain/execute-progressive-simultaneous-weaken.test.ts`.
- Modify `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`.

Cover one shared save for multiple traits, independent capped losses, success removing all Progressive markers without immediate recovery, temporary modifier consumption once, invalid/missing active ledgers before rolling, public exports, and scheduler integration with exactly one grouped roller call.

Run the focused suite and confirm it fails because the grouped executor and scheduler contract are absent. [x]

## Task 2: Implement grouped maintenance

Files:

- Create `src/modules/power-uses/domain/execute-progressive-simultaneous-weaken.ts`.
- Modify `src/modules/power-uses/index.ts`.

Require the four effect/modifier invariants, locate every active ledger, consume one shared temporary-save set, resolve one save, and apply/remove markers in request order while preserving immutable state. [x]

## Task 3: Integrate explicit turn scheduling

Files:

- Modify `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`.
- Modify `src/modules/encounter-session-state/index.ts` only if public types need forwarding.

Add `progressiveSimultaneousWeakenSaves` and `rollProgressiveSimultaneousWeaken`; run grouped requests when the ending participant is scheduled. Preserve all existing single-trait result fields. [x]

## Task 4: Validate, publish, and document

- Run focused and full tests, `npm run type`, lint, Prettier, build, and `git diff --check`. [x]
- Commit with `feat(weaken): resolve progressive simultaneous maintenance`.
- Push `origin/release/general`.
- Update the linked Obsidian research note, task ledger, index, power-gap ledger, and backlog with source page, mechanism, test totals, commit, and limits.
