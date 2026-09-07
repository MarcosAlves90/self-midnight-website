# Persistent Homing + Multi-target Weaken Implementation Plan

> **For agentic workers:** execute this plan task-by-task with TDD. Keep
> `effectRank`, `traitId` and ledger semantics explicit; do not generalize the
> three specialized schedules in this slice.

**Goal:** persist and replay a target-specific Homing + multi-target Weaken retry across encounter turns without losing target rank or ledger effects.

**Architecture:** add a dedicated immutable Weaken schedule contract in
`power-uses`, store it as optional `EncounterState` with replace/enqueue/consume
events, and consume due entries from `advanceEncounterTurn` before transient
options. Reuse the existing Weaken executor so resistance, clamping, recovery
policy and weakened-trait ledger remain centralized.

**Tech Stack:** TypeScript, Vitest, immutable encounter reducers, versioned
encounter event journal, Next.js project scripts.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-weaken-persistent-schedule-design.md`

## Global Constraints

- Use the English M&M PDF, printed pp. 186, 193 and 195, as the normative rule source.
- Preserve `effectRank`, selected `traitId`, resistance modifiers and recovery-policy fields.
- Do not mix Progressive Weaken maintenance, shared budgets, automatic target selection or lock inference into this slice.
- Preserve old optional state and transient options.
- Do not mutate input requests, encounter state or session state.

### Task 1: Schedule contract and specialized validator

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-weaken.ts`
- Create: `src/modules/power-uses/domain/homing-multi-target-weaken-schedule.ts`
- Create: `src/modules/power-uses/domain/homing-multi-target-weaken-schedule.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Produce `validatePowerHomingMultiTargetWeakenRequest(request)`.
- Produce `createHomingMultiTargetWeakenSchedule(request, targetId, occurrenceId?)`.
- Produce `validateHomingMultiTargetWeakenScheduleState`,
  `enqueueHomingMultiTargetWeakenSchedules` and
  `consumeHomingMultiTargetWeakenSchedules`.

- [x] **Step 1: Write the failing tests** for stable target-specific identity,
      exact due-turn consumption, replacement, non-pending target rejection and
      preservation of `effectRank`/`traitId`.
- [x] **Step 2: Run the focused test** and observe failure because the schedule
      module and exported validator do not exist.
- [x] **Step 3: Add the exported validator and minimal schedule module** with
      `{id, occurrenceId?, request, targetId, dueTurnKey}` and immutable helpers.
- [x] **Step 4: Run the focused test** and confirm all contract behaviors pass.
- [x] **Step 5: Commit** with `feat: add persistent homing multi-target weaken schedule`.

### Task 2: Encounter state and journal persistence

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`
- Modify: `src/modules/encounter-state/domain/encounter-event-journal.test.ts`

**Interfaces:**

- Add optional `EncounterState.homingMultiTargetWeakenSchedule`.
- Add `replace-homing-multi-target-weaken-schedule`,
  `enqueue-homing-multi-target-weaken-schedules` and
  `consume-homing-multi-target-weaken-schedules` events.

- [x] **Step 1: Write failing reducer and replay tests** that consume one
      target while another remains pending and preserve `effectRank`/`traitId`.
- [x] **Step 2: Run focused state/journal tests** and observe unknown-event or
      missing-state failures.
- [x] \*\*Step 3: Implement optional state, deep clone, participant validation
      and immutable reducer cases using schedule helpers.
- [x] **Step 4: Run focused state/journal tests** and confirm replay and
      non-mutation behavior.
- [x] **Step 5: Commit** with `feat: persist homing multi-target weaken state`.

### Task 3: Turn advancement and regression coverage

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**

- Add persisted schedule state/list options and
  `result.homingMultiTargetWeakenSchedule`.
- Reuse `rollHomingMultiTargetWeaken(request, targetId)`.

- [x] **Step 1: Write failing turn tests** for persisted miss/requeue,
      wrong-turn non-consumption, hit/removal, target rank forwarding and
      continuity without re-passing options.
- [x] **Step 2: Run focused turn tests** and observe missing option/state
      behavior.
- [x] \*\*Step 3: Hydrate persisted entries, consume the active due key, execute
      the existing free-action Weaken adapter and re-enqueue only the selected
      target while it remains in `result.homing`.
- [x] **Step 4: Run focused power, state, journal and turn tests** and fix only
      regressions caused by this slice.
- [x] **Step 5: Commit** with `feat: execute persisted homing multi-target weaken retries`.

### Task 4: Gates and knowledge-base closeout

**Files:**

- Modify: this plan, marking completed steps.
- Update: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Create/update: the Weaken research note and indexes.

- [x] **Step 1: Run** `npm test`, `npm run type`, `npm run lint`, Prettier check, `npm run build` and `git diff --check`.
- [x] **Step 2: Record exact counts, commits, PDF pages and limits** in the Obsidian note, README, index, coverage, gap, backlog, task and diary notes.
- [x] **Step 3: Commit** the closed plan with `docs: close persistent multi-target weaken slice`.
- [x] **Step 4: Push** `release/general`, verify clean status and confirm `origin/main` remains unchanged.

## Result

- Implementation commits: `0272be9`, `eb10308` and `86ba418`.
- Validation: 202 test files and 2,012 tests passed; typecheck, lint,
  Prettier, production build and `git diff --check` passed.
- The Obsidian closeout records PDF pp. 186, 193 and 195, the target-specific
  schedule, `effectRank`/`traitId`/ledger preservation and the remaining
  versioned-union/shared-budget, lock, authorization and UI boundaries.
