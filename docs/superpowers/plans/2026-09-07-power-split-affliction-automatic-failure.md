# Split Affliction Automatic Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a public Split + Affliction outcome boundary that isolates absent Fortitude/Will automatic failures per target without changing the legacy executor.

**Architecture:** Reuse `resolvePowerAfflictionAfterHitOutcome` after the single existing Split attack execution. Wrap each target in a discriminated result, chaining the session and emitting follow-up schedules only for normal resolutions. Keep the current executor as a compatibility path.

**Tech Stack:** TypeScript, Vitest, existing combat/session domain modules, Prettier, ESLint, TypeScript build.

**Spec:** `docs/superpowers/specs/2026-09-07-power-split-affliction-automatic-failure-design.md`

## Global Constraints

- Use the supplied English Mutants & Masterminds PDF as the rule source: Affliction pp. 145/149 and Split p. 195.
- Use `resolvePowerAfflictionAfterHitOutcome`; do not duplicate absent-ability preflight logic.
- Preserve `executePowerSplitWithAffliction` and all existing Homing behavior.
- Do not add dependencies or infer missing `targetCharacter` data.
- Keep one action and one attack check per Split target.

### Task 1: Establish the failing outcome contract

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

**Interfaces:**

- Consumes: existing `PowerSplitAfflictionRequest`, `targetCharacter` fixture, and session event registration.
- Produces: failing expectations for `executePowerSplitWithAfflictionOutcome` and its public barrel export.

- [ ] **Step 1: Write the failing integration test**

Add a test that registers `villain-1` with `absentAbilities: ["PRO"]`, keeps `villain-2` eligible, provides both `targetCharacter` values, and calls `executePowerSplitWithAfflictionOutcome`. Assert the first target is `automatic-failure` with null resistance/application and no conditions, while the second is `resolved` with an application and conditions. Use attack rolls `12, 12` and one eligible save roll `10`.

Add a second test with the first attack roll `1`, followed by a hit against the eligible second target. Assert the miss is `kind: "resolved"`, has null resistance/application, and the eligible target still resolves.

Import the new function in the Split test and add a barrel assertion in `src/modules/power-uses/index.test.ts`.

- [ ] **Step 2: Run the focused tests to verify RED**

Run:

```bash
npm test -- --run src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts src/modules/power-uses/index.test.ts
```

Expected: FAIL because `executePowerSplitWithAfflictionOutcome` is not exported and the requested discriminated outcome contract does not yet exist.

### Task 2: Implement the additive outcome boundary

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `resolvePowerAfflictionAfterHitOutcome`, `PowerAfflictionAfterHitOutcome`, the existing Split executor, and current follow-up builders.
- Produces: `executePowerSplitWithAfflictionOutcome` plus public target/use/result outcome types.

- [ ] **Step 1: Add the discriminated result types**

Import `SavingThrowRequest`, `AbsentAbilityId`, `resolvePowerAfflictionAfterHitOutcome`, and `PowerAfflictionAfterHitOutcome`. Define the four outcome types from the spec without changing `PowerSplitAfflictionResult`.

- [ ] **Step 2: Add the minimal per-target outcome executor**

Duplicate only the orchestration needed to preserve the existing Split attack result: validate, build stage plans, call `executePowerSplitAttack` once, iterate attacks, and use `resolvePowerAfflictionAfterHitOutcome` for hits. Return misses as `kind: "resolved"`; return automatic failures without follow-up schedules; retain the existing secondary/progressive/concentration builders for normal resolutions. Chain `currentSession` and aggregate events for each target.

- [ ] **Step 3: Export the function and types**

Export `executePowerSplitWithAfflictionOutcome` and all four outcome types from `src/modules/power-uses/index.ts` alongside the existing Split Affliction exports.

- [ ] **Step 4: Run the focused tests to verify GREEN**

Run the focused command from Task 1. Expected: all existing Split Affliction tests and the new automatic-failure tests pass.

### Task 3: Regression, documentation, and publication

**Files:**

- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Power Split Affliction Automatic Failure.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Efeitos e Modificadores.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: focused and regression validation output, commit hash, and `release/general` publication state.
- Produces: traceable Obsidian evidence and a pushed commit with `origin/main` unchanged.

- [ ] **Step 1: Run regression and repository gates**

Run the Split Affliction/power-use regression, full test suite, typecheck, lint, Prettier check, build, and `git -c core.whitespace=cr-at-eol diff --check`. Record exact counts and failures; do not claim completion from partial checks.

- [ ] **Step 2: Update the Obsidian knowledge base**

Create the research note with separate Livro/Código/Inferência/Limites sections, link it from README, coverage, combat gaps, power gaps, backlog, tasks, and diary, and record the verified PDF pages, tests, commit, branch, and preserved `origin/main`.

- [ ] **Step 3: Commit and push the vertical slice**

Create one focused commit containing code/tests/spec/plan, push `release/general`, verify local/remote parity and `origin/main` unchanged, then record the final hash in the Obsidian notes.
