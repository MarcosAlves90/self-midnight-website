# Homing Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop Homing continuations when the caller reports one of the rule's explicit lock-breaking conditions.

**Architecture:** Keep target/sense/Counter modeling outside the domain for now. Add a small optional enum to the shared attack rule, let the shared executor suppress retries on the current miss, and make generic and specialized retry executors fail before action/roll when an already queued request is explicitly invalidated.

**Tech Stack:** TypeScript, Vitest, immutable domain reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-homing-lock-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source; the caller must provide observed lock-break facts explicitly.
- Work only on `release/general`; keep `origin/main` untouched.
- Preserve existing Homing behavior when `homingBreakReason` is absent.
- Apply TDD: each new behavior has a failing test before production code.
- Do not infer senses, concealment, Countering, target switching, or geometry.

---

### Task 1: Shared lock-break contract

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `PowerAttackRule`, generic Homing retry.
- Produces: `PowerHomingBreakReason`, retry suppression, and pre-roll invalidation guard.

- [x] **Step 1: Write failing tests**

For `concealment`, `countered`, and `different-target`, assert that a missed attack returns no `homing`. Also assert that a scheduled retry carrying a reason throws before its roller is called.

- [x] **Step 2: Run focused tests to verify RED**

Run `npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts`.

Expected: FAIL because the optional rule field and validation do not exist.

- [x] **Step 3: Implement minimal enum validation and guard**

Validate the optional reason against the three literal values. `createHomingRetry` returns `undefined` when it is present; `executeHomingPowerAttack` rejects a scheduled request with the reason before checking the roller.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the generic Homing test file and confirm existing plus new tests pass.

- [x] **Step 5: Export and commit**

```bash
git add src/modules/power-uses/domain/execute-power-attack.ts src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/index.ts
git commit -m "feat(combat): enforce homing lock breaks"
git push origin release/general
```

### Task 2: Specialized retry guards

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

**Interfaces:**

- Consumes: `PowerHomingBreakReason` and specialized retry requests.
- Produces: pre-roll lock-break guards for Damage and Weaken.

- [x] **Step 1: Write failing specialized tests**

Pass a break reason in a scheduled Damage and Weaken retry, assert the stable lock-invalid error, and assert neither roller was called.

- [x] **Step 2: Run focused tests to verify RED**

Run both specialized test files. Expected: each new guard test fails because the wrapper currently delegates to the attack pipeline.

- [x] **Step 3: Add guards before specialized execution**

Reject the reason before configured-application checks, action consumption, or D20 rolling. Initial miss suppression already comes from the shared attack result.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the generic, Damage, and Weaken focused files.

- [x] **Step 5: Commit and push**

```bash
git add src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts src/modules/power-uses/domain/execute-power-attack-weaken.ts src/modules/power-uses/domain/execute-power-attack-weaken.test.ts
git commit -m "fix(powers): reject broken homing retries"
git push origin release/general
```

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-homing-lock-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-homing-lock.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Homing.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

**Interfaces:**

- Consumes: focused/full validation and PDF evidence in [[_Pesquisa - Homing]].
- Produces: closed lock-break ledger and the next explicit Homing gap.

- [x] **Step 1: Run the full gate**

Run `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <changed files>`, `git -c core.whitespace=cr-at-eol diff --check`, and `npm run build`.

- [x] **Step 2: Update Obsidian**

Record printed/PDF page mapping, explicit-cause boundary, test counts, commit hashes, links, and remaining sensory/geometry/queue gaps.

- [x] **Step 3: Close and publish docs**

Check completed steps, add exact verification results, commit with `docs(combat): close homing lock ledger`, and push `origin/release/general`.

## Published result

- Full gate: 149 files and 1,139 tests passed; type, lint, Prettier, diff check, and build passed.
- Commits: `4227569`, `e08ea84`, and this documentation closure commit, all published to `origin/release/general`.
- Obsidian was updated with the printed/PDF page mapping, explicit-cause boundary, verification, and remaining Homing modeling gaps.
