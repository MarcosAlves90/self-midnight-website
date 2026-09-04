# Weaken Alternate Resistance Implementation Plan

> **For agentic workers:** Follow TDD: write the failing contract tests, observe the expected failure, then implement the smallest change and re-run the focused suite.

**Goal:** Enforce the source-backed `Alternate Resistance` requirement across all existing Weaken executors.

**Architecture:** Keep `getWeakenResistance` as the shared policy boundary and move its call ahead of any side effects in each Weaken entry point.

**Spec:** `docs/superpowers/specs/2026-09-04-weaken-alternate-resistance-design.md`

## Global constraints

- Use the supplied English PDF, Chapter 6, printed pp. 188–190.
- Preserve generic `resistencia-alternativa` and existing Fortitude behavior.
- Publish only to `origin/release/general`; leave `origin/main` untouched.

## Task 1: Add RED tests [x]

- Modify `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts` to prove Will without the extra fails before attack/action and Will with the extra works.
- Add focused helper coverage if needed for invalid resistance values.
- Run the focused tests and observe the missing guard. [x]

## Task 2: Implement shared preflight [x]

- Modify `src/modules/power-uses/domain/weaken-resolution.ts` to require `resistencia-alternativa` for a non-default resistance.
- Modify initial, Progressive, Simultaneous, Concentration, and Progressive Simultaneous executors to resolve resistance before side effects and reuse the resolved value.

## Task 3: Validate, publish, and document

- Run focused/full tests, `npm run type`, lint, Prettier, build, and `git diff --check`. [x]
- Commit with `fix(weaken): enforce alternate resistance extra` and push `origin/release/general`.
- Update the Obsidian research note, task ledger, index, power-gap ledger, and backlog.
