# Persistent Homing + Multi-target Affliction Implementation Plan

> **For agentic workers:** execute this plan task-by-task with TDD. Keep the
> schedule specific to Affliction; do not generalize the Damage/Weaken payloads
> during this slice.

**Goal:** persist and replay a target-specific Homing + multi-target Affliction retry across encounter turns without losing stages or condition identity.

**Architecture:** add a dedicated immutable schedule contract in `power-uses`,
store it as an optional `EncounterState` field with replace/enqueue/consume
events, and consume due entries from `advanceEncounterTurn` before legacy
transient options. Reuse the specialized Affliction executor so resistance,
stage transitions and condition ledgers remain in one place.

**Tech Stack:** TypeScript, Vitest, immutable encounter reducers, versioned
encounter event journal, Next.js project scripts.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-affliction-persistent-schedule-design.md`

## Global Constraints

- Use the English M&M PDF, printed pp. 149, 193 and 195, as the normative rule source.
- Keep the schedule target-specific and preserve `conditionInstanceIdPrefix`.
- Do not mix Weaken persistence, shared budgets, automatic target selection, or lock inference into this slice.
- Preserve old optional state and transient options.
- Do not mutate input requests, encounter state or session state.

### Task 1: Schedule contract and specialized validator

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-homing-multi-target-affliction.ts`
- Create: `src/modules/power-uses/domain/homing-multi-target-affliction-schedule.ts`
- Create: `src/modules/power-uses/domain/homing-multi-target-affliction-schedule.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Produce `validatePowerHomingMultiTargetAfflictionRequest(request)`.
- Produce `createHomingMultiTargetAfflictionSchedule(request, targetId, occurrenceId?)`.
- Produce `validateHomingMultiTargetAfflictionScheduleState`,
  `enqueueHomingMultiTargetAfflictionSchedules` and
  `consumeHomingMultiTargetAfflictionSchedules`.

- [x] **Step 1: Write the failing tests** for a stable target-specific ID,
      exact due-turn consumption, replacement by occurrence identity, rejection of
      a non-pending target, and preservation of the Affliction request.
- [x] **Step 2: Run the focused test** and observe failure because the contract
      and exported validator do not exist.
- [x] **Step 3: Add the exported validator and minimal schedule module** with
      `{id, occurrenceId?, request, targetId, dueTurnKey}` and immutable queue helpers.
- [x] **Step 4: Run the focused test** and confirm all contract behaviors pass.
- [x] **Step 5: Commit** with `feat: add persistent homing multi-target affliction schedule`.

### Task 2: Encounter state and journal persistence

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`
- Modify: `src/modules/encounter-state/domain/encounter-event-journal.test.ts`

**Interfaces:**

- Add optional `EncounterState.homingMultiTargetAfflictionSchedule`.
- Add `replace-homing-multi-target-affliction-schedule`,
  `enqueue-homing-multi-target-affliction-schedules` and
  `consume-homing-multi-target-affliction-schedules` events.

- [x] **Step 1: Write failing reducer and replay tests** that enqueue and
      consume the selected target while another target remains pending, then
      serialize and replay the event journal.
- [x] **Step 2: Run the focused state/journal tests** and observe unknown-event
      or missing-state failures.
- [x] \*\*Step 3: Implement optional state, deep clone, participant validation
      and immutable reducer cases using the schedule helpers.
- [x] **Step 4: Run the focused state/journal tests** and confirm replay and
      non-mutation behavior.
- [x] **Step 5: Commit** with `feat: persist homing multi-target affliction state`.

### Task 3: Turn advancement and regression coverage

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**

- Add persisted schedule state/list options and
  `result.homingMultiTargetAfflictionSchedule`.
- Reuse the existing `rollHomingMultiTargetAffliction(request, targetId)` callback.

- [x] **Step 1: Write failing turn tests** for persisted miss/requeue,
      persisted hit/removal, wrong-turn non-consumption, and continuation without
      re-passing options; assert stage/condition identifiers are forwarded.
- [x] **Step 2: Run the focused turn tests** and observe missing option/state
      behavior.
- [x] \*\*Step 3: Hydrate persisted entries, consume the active due key, execute
      the same free-action Affliction adapter, and re-enqueue only the selected
      target when it remains in `result.homing`.
- [x] **Step 4: Run focused power, state, journal and turn tests** and fix only
      regressions caused by this slice.
- [x] **Step 5: Commit** with `feat: execute persisted homing multi-target affliction retries`.

### Task 4: Gates and knowledge-base closeout

**Files:**

- Modify: this plan, marking every completed step.
- Update: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Create/update: the corresponding Affliction research note and indexes.

- [x] **Step 1: Run** `npm test`, `npm run type`, `npm run lint`, `npx prettier --check` on changed files, `npm run build` and `git diff --check`.
- [x] **Step 2: Record exact counts, commit hashes, source pages and limits** in the Obsidian note, README, index, coverage, gap, backlog, task and diary notes.
- [x] **Step 3: Commit** the closed plan with `docs: close persistent multi-target affliction slice`.
- [x] **Step 4: Push** `release/general`, verify clean status and confirm `origin/main` remains unchanged.

## Result

- Implementation commits: `fccfe41`, `a61c9f7`, `db955fe`, `d209bbd`.
- Validation: 201 files/2,006 tests; typecheck, lint, Prettier, build and
  `git diff --check` approved.
- Dynamic Obsidian documentation updated with PDF evidence, code boundary and
  remaining Weaken/union/lock limitations.
