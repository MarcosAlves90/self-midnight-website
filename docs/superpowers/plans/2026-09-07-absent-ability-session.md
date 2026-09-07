# Absent Ability Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Represent explicit Absent Ability metadata in the session state and expose deterministic participant-scoped queries without inferring downstream rules.

**Architecture:** Reuse `AbilityId`/`ABILITY_IDS` and the immutable registration pattern already used by `baseAbilityRanks`. Add one optional field to participant state and one optional registration-event payload; keep all rule-specific consequences outside this slice.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-07-absent-ability-session-design.md`

## Global Constraints

- Primary source: English PDF, Chapter 3, pp. 108–109.
- Absent Ability is not `Debilitated`, rank `0`, a missing snapshot, or a label-derived inference.
- Preserve legacy events, immutability, deterministic order, and journal version compatibility.
- Do not implement automatic check failure, defense/attack consequences, immunity, or UI in this slice.

---

### Task 1: Define the explicit absent-ability contract

**Files:**

- Create: `src/modules/session-state/domain/session-absent-ability.ts`
- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/index.ts`
- Test: `src/modules/session-state/domain/session-absent-ability.test.ts`
- Test: `src/modules/session-state/domain/session-state.test.ts`

- [ ] **Step 1: Write the failing tests**

  Cover canonical catalog order, invalid/duplicate IDs, registration,
  idempotent retry, legacy backfill, conflicting metadata, participant-scoped
  queries, and non-mutation.

- [ ] **Step 2: Run the focused tests and verify RED**

  Run: `npx vitest run src/modules/session-state/domain/session-absent-ability.test.ts src/modules/session-state/domain/session-state.test.ts --no-file-parallelism`

  Expected: failure because the public query/module and event field do not yet
  exist.

- [ ] **Step 3: Implement the smallest production contract**

  Add validation/cloning/equality helpers, optional event/state metadata,
  immutable registration/backfill/conflict semantics, and public queries.

- [ ] **Step 4: Run focused tests and verify GREEN**

  Re-run the focused command and confirm the new contract passes.

- [ ] **Step 5: Run session-state regression and format changed files**

  Run the session-state test set and Prettier only on changed files.

- [ ] **Step 6: Commit implementation**

  Commit: `feat: represent absent abilities in session state`.

### Task 2: Verify, document, and publish

**Files:**

- Modify: this plan
- Create/modify: Obsidian research note, README, index, coverage map, gaps,
  backlog, tasks, and diary.

- [ ] **Step 1: Run all gates**

  Run `npm test`, `npm run type`, `npm run lint`, targeted Prettier,
  `npm run build`, and `git -c core.whitespace=cr-at-eol diff --check`.

- [ ] **Step 2: Record evidence and limits in Obsidian**

  Link the PDF rule, implementation, tests, and explicit downstream gaps.

- [ ] **Step 3: Commit documentation**

  Commit: `docs: close absent ability session slice`.

- [ ] **Step 4: Push and verify branches**

  Push `release/general`, confirm a clean checkout, and confirm
  `origin/main` remains unchanged.
