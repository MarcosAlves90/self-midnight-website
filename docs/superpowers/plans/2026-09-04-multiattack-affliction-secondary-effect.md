# Multiattack Affliction Secondary Effect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emit and resolve explicit delayed Affliction resistance requests for
each successful Multiattack target.

**Architecture:** Reuse the existing `resolvePowerAfflictionAfterHit` path
for the delayed save, adding a typed secondary request that carries the
configured save/stages and actor turn key. Extend the Multiattack Affliction
composition and encounter-turn adapter with explicit ordered schedules while
leaving queue persistence and non-stacking policy to a later slice.

**Tech Stack:** TypeScript, Vitest, existing power-use and encounter-session
domains.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-affliction-secondary-effect-design.md`

## Global Constraints

- Use the supplied English Mutants & Masterminds PDF, Chapter 6, pp. 195–196 (physical PDF pages 196–197).
- Preserve one independent Multiattack check per target and no new attack for the delayed Secondary Effect.
- Keep existing Damage Secondary Effect, ordinary Affliction, and legacy requests backward compatible.
- Publish only to `origin/release/general`; keep `origin/main` untouched.

---

### Task 1: Secondary Affliction request and executor

**Files:**

- Create: `src/modules/power-uses/domain/execute-secondary-power-attack-affliction.ts`
- Create: `src/modules/power-uses/domain/execute-secondary-power-attack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes `PowerAttackWithAfflictionRequest`, `AfflictionResistance`,
  `AfflictionStage`, `resolvePowerAfflictionAfterHit`, and `SessionState`.
- Produces `SecondaryAfflictionRequest` and
  `executeSecondaryPowerAttackWithAffliction` for composition and turn
  dispatch.

- [x] **Step 1: Write the failing test**

  Add a secondary Affliction request with `save`, `stages`, and
  `initialTurnKey`; assert the executor performs one normal save, applies the
  selected stage, preserves the request and does not create an attack result.
  Add a validation case for a request without `efeito-secundario`.

- [x] **Step 2: Run the focused test to verify it fails**

  Run `npm test -- --run src/modules/power-uses/domain/execute-secondary-power-attack-affliction.test.ts`.
  Expected: FAIL because the request type and executor do not exist.

- [x] **Step 3: Implement the minimal executor**

  Add the request type with the existing Affliction request fields plus
  `save`, `stages`, and `initialTurnKey`. Validate the secondary modifier and
  required fields, build a `PowerAfflictionAttackContext` from the configured
  effect, and delegate to `resolvePowerAfflictionAfterHit` with no attack
  roller. Export the request/result through the power-use barrel.

- [x] **Step 4: Run the focused test to verify it passes**

  Run the same Vitest command and confirm the executor tests pass.

- [x] **Step 5: Commit**

  `git add src/modules/power-uses/domain/execute-secondary-power-attack-affliction.ts src/modules/power-uses/domain/execute-secondary-power-attack-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-affliction.ts src/modules/power-uses/index.ts && git commit -m "feat(affliction): add secondary effect executor"`

### Task 2: Multiattack Affliction composition

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`

**Interfaces:**

- Consumes `SecondaryAfflictionRequest` from Task 1.
- Produces `secondaryEffect` on each target result and ordered
  `secondaryAfflictions` on the composition result.

- [x] **Step 1: Write the failing test**

  Replace the Secondary Effect rejection/omission contract with a test using
  one hit and one miss. Assert the hit has one schedule with the full rank,
  configured save/stages, and `1:actorId`; assert the miss and aggregate have
  no schedule for it.

- [x] **Step 2: Run the focused test to verify it fails**

  Run `npm test -- --run src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`.
  Expected: FAIL because Multiattack Affliction has no secondary schedule.

- [x] **Step 3: Implement the minimal composition**

  Detect `efeito-secundario` only for successful attacks, construct the
  explicit request from the target's resistance data and precomputed stage
  plan, assign the current round/actor turn key, and append it in target order.
  Keep the initial Affliction save/application unchanged.

- [x] **Step 4: Run the focused test to verify it passes**

  Run the focused Multiattack Affliction test and the existing Affliction
  regressions.

- [x] **Step 5: Commit**

  `git add src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts && git commit -m "feat(powers): compose multiattack affliction secondary effect"`

### Task 3: Encounter-turn dispatch

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**

- Consumes `SecondaryAfflictionRequest` and
  `executeSecondaryPowerAttackWithAffliction`.
- Produces `secondaryAfflictionResistances` in the turn result and an options
  map keyed by the actor whose turn ended.

- [x] **Step 1: Write the failing test**

  Add an explicit ending-actor schedule and assert one Affliction resistance
  is resolved at turn advance, with no additional attack action and one roll.

- [x] **Step 2: Run the focused test to verify it fails**

  Run `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`.
  Expected: FAIL because the options/result path does not exist.

- [x] **Step 3: Implement the minimal dispatch**

  Validate the actor key/request shape alongside the existing Damage secondary
  schedule, execute requests only for `endingParticipantId`, thread the
  resulting session through the list, and return typed results without
  changing encounter actions.

- [x] **Step 4: Run the focused test to verify it passes**

  Run the turn test plus the Multiattack Affliction and secondary executor
  tests.

- [x] **Step 5: Commit**

  `git add src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts && git commit -m "feat(encounter): dispatch secondary affliction"`

### Task 4: Verification and documentation

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack Affliction Secondary Effect.md`
- Modify: Obsidian index, coverage map, powers gap, prioritized backlog, and development task ledger.
- Modify: `docs/superpowers/specs/2026-09-04-multiattack-affliction-secondary-effect-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-affliction-secondary-effect.md`

- [x] **Step 1: Run the full verification gate**

  Run focused tests, `npm test -- --run`, `npm run type`, `npm run lint`,
  targeted Prettier, `git diff --check`, and `npm run build`. Record counts,
  preexisting warnings, and the published commit.

- [x] **Step 2: Update the Obsidian ledger**

  Record the English PDF pages, observed code gap, contract, invariants,
  implementation, validation, explicit non-goals, commit, and next slice with
  wikilinks from the README and indexes.

- [x] **Step 3: Close the plan and commit documentation**

  Mark all plan steps complete, add the result, run `git diff --check`, then
  commit and push the repository plan/spec as a focused documentation change.

- [x] **Step 4: Commit**

  `git add docs/superpowers/specs/2026-09-04-multiattack-affliction-secondary-effect-design.md docs/superpowers/plans/2026-09-04-multiattack-affliction-secondary-effect.md && git commit -m "docs(affliction): close secondary effect ledger"`

## Result

Implemented in `d18db79` and published to `origin/release/general`. The
Multiattack Affliction composition now exposes one explicit delayed secondary
save per successful hit, and the encounter adapter resolves it at the ending
actor's turn without an additional attack action.
