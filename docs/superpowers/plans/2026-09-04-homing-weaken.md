# Homing + Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose bounded Homing retries with the complete Weaken attack and trait-ledger pipeline.

**Architecture:** Wrap the existing `PowerAttackWithWeakenRequest` in a typed retry envelope, reuse generic Homing turn-key calculations, and delegate every retry to `executePowerAttackWithWeaken`. Add a separate scheduler contract so the existing explicit agendas remain typed and the returned encounter/session state is chained.

**Tech Stack:** TypeScript, Vitest, immutable domain event reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-homing-weaken-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source for Homing; do not add Homing to the direct-saving-throw Affliction operation.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve existing Weaken semantics, including object targets, Alternate Resistance, Affects Insubstantial, Incurable, Progressive, and Concentration flags.
- Apply TDD: every production behavior has a test that failed before implementation.
- Do not introduce a generic retry queue abstraction.

---

### Task 1: Specialized Weaken Homing executor

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `PowerAttackWithWeakenRequest`, generic Homing turn-key helpers, and the existing Weaken executor.
- Produces: `PowerHomingWeakenRequest`, `executeHomingPowerAttackWithWeaken`, and `homing` on `PowerAttackWithWeakenResult`.

- [x] **Step 1: Write failing tests**

Add tests proving that a ranged Weaken miss preserves the full request, a retry hit uses `free` and creates the normal `WeakenedTrait`, another miss decrements the budget, and turn/budget violations fail before rolling.

- [x] **Step 2: Run the focused test to verify RED**

Run `npm test -- --run src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`.

Expected: FAIL because the specialized Homing type/function/result field do not exist.

- [x] **Step 3: Implement the minimal wrapper**

On an initial miss, wrap the full Weaken request. On retry, validate active actor, exact turn key, and configured applications, clone only the nested action as `free`, delegate to `executePowerAttackWithWeaken`, and create a new specialized retry only after a miss with remaining budget.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the Weaken test file and confirm all tests pass, including existing specialized behavior.

- [x] **Step 5: Export and commit the executor**

```bash
git add src/modules/power-uses/domain/execute-power-attack-weaken.ts src/modules/power-uses/domain/execute-power-attack-weaken.test.ts src/modules/power-uses/index.ts
git commit -m "feat(weaken): compose homing retries"
git push origin release/general
```

Published as `c9641f5`.

### Task 2: Encounter scheduler integration

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**

- Consumes: `PowerHomingWeakenRequest`, `executeHomingPowerAttackWithWeaken`.
- Produces: `homingWeakens` schedule option, roller, and result collection.

- [x] **Step 1: Write failing scheduler test**

Schedule a retry for the participant becoming active, supply an attack hit and failed Weaken resistance roll, and assert the free-action attack, trait loss, and propagated session state.

- [x] **Step 2: Run the scheduler test to verify RED**

Run `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`.

Expected: FAIL because the specialized schedule option/result field do not exist.

- [x] **Step 3: Add validation and state threading**

Validate participant key, nested actor identity, positive attempt budget, and nonempty turn key. Execute the specialized retries after the turn advance and assign both returned encounter and session before subsequent schedules.

- [x] **Step 4: Run focused scheduler and Weaken tests**

Run both focused files and confirm they pass.

- [x] **Step 5: Commit and push the scheduler**

```bash
git add src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts
git commit -m "feat(encounter): schedule homing weaken retries"
git push origin release/general
```

Published as `e859213`.

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-homing-weaken-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-homing-weaken.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Homing.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

**Interfaces:**

- Consumes: focused/full test output, commit hashes, and Homing evidence in [[_Pesquisa - Homing]].
- Produces: closed ledger for Homing + Weaken and an explicit next gap.

- [x] **Step 1: Run the full gate**

Run `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <changed files>`, `git -c core.whitespace=cr-at-eol diff --check`, and `npm run build`; record exact outcomes and existing warnings.

- [x] **Step 2: Update Obsidian**

Record the source page, executor/scheduler evidence, focused/full counts, commit hashes, next gap, and links between Homing, Weaken, Gaps, Backlog, Index, and Tasks.

- [x] **Step 3: Close and publish docs**

Check every completed plan step, add verification results, commit with `docs(weaken): close homing ledger`, and push `origin/release/general`.

Verification result: 149 test files and 1,133 tests passed; type, lint, Prettier, diff check, and build passed. Lint still reports four pre-existing warnings and build still reports the non-blocking Edge Runtime warning.
