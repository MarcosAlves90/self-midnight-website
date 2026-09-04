# Precise Weaken Implementation Plan

> **For agentic workers:** Follow TDD: write the failing contract tests, observe the expected failure, then implement the smallest change and re-run the focused suite.

**Goal:** Add source-backed subset validation for `Precise + Simultaneous Weaken` while preserving legacy explicit trait-list callers.

**Architecture:** Keep selection in the existing simultaneous executor; add only an optional explicit available-set boundary and an effect-specific catalog entry. Do not introduce a character-trait registry.

**Spec:** `docs/superpowers/specs/2026-09-04-precise-weaken-design.md`

## Global constraints

- Use the supplied English PDF, Chapter 6, printed p. 187, as the rule authority.
- Keep `origin/main` untouched; publish only to `origin/release/general`.
- Validation must precede attack roller, action consumption, temporary-modifier consumption, and state mutation.
- Preserve compatibility for existing simultaneous requests that omit `availableTraitIds`.

## Task 1: Add RED tests

Files:

- Modify `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`.
- Modify `src/lib/powers/modifiers.test.ts` if the catalog contract needs a focused assertion.

Cover:

- `Precise` allows one selected trait from an explicit available set.
- Selected ids must be a subset of the available set.
- A non-Precise simultaneous power must select the complete available set.
- Invalid available ids and missing available set fail before any roller/action.
- The effect-specific catalog entry is flat `+1`, applies only to `enfraquecer`, and does not alter generic `preciso`.

Run the focused suite and confirm it fails because the new contract is absent. [x]

## Task 2: Implement the minimal contract

Files:

- Modify `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.ts`.
- Modify `src/lib/powers/modifiers.ts`.

Add request validation and subset/complete-set checks before `executePowerAttack`. Reuse existing id validation and modifier lookup. Keep legacy omitted-set behavior unchanged. [x]

Run the focused suite, then type, lint, format, and build checks. [x]

## Task 3: Publish and document

- Run the full suite and `git diff --check`. [x]
- Commit with `feat(weaken): support precise trait selection`.
- Push `origin/release/general`.
- Update the linked Obsidian research note, task ledger, index, and power-gap/backlog ledgers with the PDF page, contract, test totals, commit, and non-goals.
