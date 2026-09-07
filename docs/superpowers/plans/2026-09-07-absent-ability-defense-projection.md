# Absent Ability Defense Projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Project the explicit Absent Ability defense consequences already defined by the PDF without changing legacy sessions or unrelated defenses.

**Architecture:** Keep absence in `session-state`; let `character-defense` consume the participant-scoped query at its existing projection boundary. Preserve numeric evidence in each defense entry and annotate only unavailable defenses.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-07-absent-ability-defense-projection-design.md`

## Global Constraints

- Primary source: English PDF, Chapter 3, pp. 108–109.
- Only `Dodge`/`esquiva`, `Fortitude`/`fortitude`, and `Will`/`vontade` are in scope.
- Preserve Parry, Resistance/Toughness, attacks, skills, legacy sessions, and condition precedence.
- Do not infer absence from rank, labels, participant kind, or conditions.

---

### Task 1: Project absent-ability defense consequences

**Files:**

- Modify: `src/modules/character-defense/domain/types.ts`
- Modify: `src/modules/character-defense/domain/project-character-defenses.ts`
- Test: `src/modules/character-defense/domain/project-character-defenses.test.ts`

- [x] **Step 1: Write failing regression tests**

  Cover AGI→Dodge, VIG→Fortitude, INT/PRO/PRE→Will, preservation of other
  defenses and metadata, participant scoping, and legacy behavior.

- [x] **Step 2: Run focused tests and verify RED**

  Run: `npx vitest run src/modules/character-defense/domain/project-character-defenses.test.ts --no-file-parallelism`

  Expected: absent defenses continue returning their numeric totals.

- [x] **Step 3: Implement the smallest projection change**

  Map only the explicit defense consequences, set unavailable totals to zero,
  and annotate the triggering canonical IDs.

- [x] **Step 4: Run focused tests and verify GREEN**

  Re-run the focused file and the character-defense regression.

- [x] **Step 5: Format changed files and commit**

  Commit: `feat: project absent ability defense limits`.

### Task 2: Verify, document, and publish

**Files:**

- Modify: this plan
- Create/modify: Obsidian research note, README, index, coverage map, gaps,
  backlog, tasks, and diary.

- [x] **Step 1: Run all gates**

  Run `npm test`, `npm run type`, `npm run lint`, targeted Prettier,
  `npm run build`, and `git -c core.whitespace=cr-at-eol diff --check`.

- [x] **Step 2: Record source evidence and limits in Obsidian**

  Link the PDF pages, projected defense mapping, validation, and remaining
  absent-ability consequences.

- [x] **Step 3: Commit documentation**

  Commit: `docs: close absent ability defense slice`.

- [x] **Step 4: Push and verify branches**

  Push `release/general`, confirm it is clean, and confirm `origin/main` is
  unchanged.

## Result

- RED showed Dodge, Fortitude, and Will still using numeric totals despite
  explicit absent-ability metadata.
- GREEN passed with 31 focused defense tests; character-defense plus
  combat-resolution regression passed with 99 tests.
- Full suite passed with 205 files and 2,042 tests.
- Typecheck, lint (0 errors/4 historical warnings), targeted Prettier, build,
  and diff check passed.
- Implementation published in `395555e`; documentation is being closed in the
  following commit on `origin/release/general`.
- `origin/main` remains at `3a1390c992f8b44f0ef260e345c28302bc596123`.
- Limits preserved: no Parry/Resistance changes, no attack or skill behavior,
  no rank/label inference, and no UI/Firebase/schema changes.
