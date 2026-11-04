# Homing + Damage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compose bounded Homing retries with the complete Damage Resistance pipeline and the encounter-turn scheduler.

**Architecture:** Keep the generic attack executor as the source of Homing turn-key and attack semantics, then wrap the specialized Damage request around that retry contract. `advanceEncounterTurn` receives a separate typed schedule for specialized Damage retries and threads the returned encounter/session state through subsequent scheduled work.

**Tech Stack:** TypeScript, Vitest, domain event reducers, npm scripts.

**Spec:** `docs/superpowers/specs/2026-09-04-homing-damage-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF as the primary rule source; do not infer a new Affliction Homing rule from the implementation.
- Keep `origin/main` untouched; work and publish only on `release/general`.
- Preserve immutable encounter/session transitions and existing public contracts.
- Apply TDD: every production behavior must have a test that failed before implementation.
- Do not add a generic queue abstraction for one specialized pipeline.

---

### Task 1: Specialized Damage Homing contract

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `PowerHomingAttackRequest`, `executePowerAttack`, `PowerAttackWithDamageResistanceRequest`.
- Produces: `PowerHomingDamageResistanceRequest`, `executeHomingPowerAttackWithDamageResistance`, and `homing` on the specialized result.

- [x] **Step 1: Write the failing tests**

Add tests that assert:

```ts
const first = executePowerAttackWithDamageResistance(
  createStartedEncounter(),
  createSessionState(),
  homingDamageRequest(),
  vi.fn().mockReturnValueOnce(1),
);

expect(first.homing).toMatchObject({
  use: homingDamageRequest(),
  attemptsRemaining: 1,
});

const retry = executeHomingPowerAttackWithDamageResistance(
  createStartedEncounter(),
  createSessionState(),
  specializedHomingRequest(),
  vi.fn().mockReturnValueOnce(15).mockReturnValueOnce(9),
);

expect(retry.attack.execution.action).toEqual({
  type: "spend-action",
  participantId: "hero-1",
  actionType: "free",
});
expect(retry.resistance?.outcome).toBe("failed");
expect(retry.consequence).not.toBeNull();
```

Also cover a second miss decrementing `attemptsRemaining`, turn-key mismatch, and a request whose configured applications are insufficient.

- [x] **Step 2: Run the focused tests to verify RED**

Run `npm test -- --run src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`.

Expected: FAIL because the specialized Homing type/function/result field do not exist yet.

- [x] **Step 3: Implement the smallest specialized wrapper**

Reuse the generic executor's Homing turn-key rules. On an initial miss, wrap the full Damage request instead of exposing only `PowerAttackUseRequest`. On a retry, clone `request.use.use.rule` with `actionType: "free"`, call `executePowerAttackWithDamageResistance`, and only create another specialized retry when the attack misses and budget remains.

- [x] **Step 4: Run focused tests to verify GREEN**

Run `npm test -- --run src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts` and confirm all tests in that file pass.

- [x] **Step 5: Export the public specialized contract**

Export the new function and request type from `src/modules/power-uses/index.ts`, then rerun the focused test file.

- [x] **Step 6: Commit the implementation slice**

```bash
git add src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts src/modules/power-uses/index.ts
git commit -m "feat(combat): compose homing damage retries"
git push origin release/general
```

Published as `1ccfdac`.

### Task 2: Specialized scheduler integration

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**

- Consumes: `PowerHomingDamageResistanceRequest`, `executeHomingPowerAttackWithDamageResistance`.
- Produces: `homingDamageResistances` schedule option and result collection.

- [x] **Step 1: Write the failing scheduler test**

Schedule a `PowerHomingDamageResistanceRequest` for the participant becoming active, supply two D20 results (attack hit, resistance save), and assert the retry is reported, uses a free action, and resolves Damage Resistance.

- [x] **Step 2: Run the focused scheduler test to verify RED**

Run `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`.

Expected: FAIL because the specialized schedule option/result field do not exist.

- [x] **Step 3: Add typed validation and state threading**

Validate participant key, actor identity, request shape, positive budget, and nonempty turn key. Execute specialized retries after the encounter advances and propagate both `nextEncounter` and `nextSession` before later scheduled operations run.

- [x] **Step 4: Run focused scheduler and power tests**

Run both focused files and confirm they pass.

- [x] **Step 5: Commit and push the scheduler slice**

```bash
git add src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts
git commit -m "feat(encounter): schedule homing damage retries"
git push origin release/general
```

Published as `caf133f`.

### Task 3: Verification and knowledge-base closure

**Files:**

- Modify: `docs/superpowers/specs/2026-09-04-homing-damage-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-homing-damage.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Homing.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`

**Interfaces:**

- Consumes: focused/full test output, git commit hashes, and the English PDF evidence already recorded in [[_Pesquisa - Homing]].
- Produces: a closed implementation ledger with explicit remaining Homing + Weaken and Affliction operation boundaries.

- [x] **Step 1: Run the full verification gate**

Run `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <changed files>`, `git -c core.whitespace=cr-at-eol diff --check`, and `npm run build`. Record exact outcomes and any pre-existing warnings.

- [x] **Step 2: Update the Obsidian evidence trail**

Record source/chapter/page, implementation evidence, focused/full test counts, commit hashes, and the next independent gap. Add wikilinks in the Homing note, update the Gaps and Backlog ledgers, and keep the index row coherent.

- [x] **Step 3: Mark plan/spec complete and publish docs**

Check all completed steps, add the final verification block, commit only the plan/spec/docs changes with `docs(combat): close homing damage ledger`, and push `origin/release/general`.

Verification result: 149 test files and 1,127 tests passed; type, lint, Prettier, diff check, and build passed. Lint still reports four pre-existing warnings and build still reports the non-blocking Edge Runtime warning.
