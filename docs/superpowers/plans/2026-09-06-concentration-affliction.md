# Concentração em Aflição Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement explicit, action-consuming Concentration Affliction maintenance for the single-target power attack pipeline.

**Architecture:** Keep Concentration separate from the encounter scheduler. The initial attack emits a serializable maintenance token; a focused executor validates the token and current turn, resolves the normal Affliction resistance without an attack check, applies or removes conditions, and returns the next token. Reuse existing Affliction stage construction, temporary-modifier consumption, character save projection, and encounter action guards.

**Tech Stack:** TypeScript, Vitest, existing encounter/session reducers, Prettier, ESLint, Next build.

**Spec:** `docs/superpowers/specs/2026-09-06-concentration-affliction-design.md`

## Global Constraints

- Use `concentracao-aflicao` as the effect-specific +1-per-rank extra; do not reinterpret generic `concentracao`.
- The initial attack remains one attack plus one resistance check and spends one standard action.
- Maintenance has no attack check and spends exactly one standard action on the actor's next turn.
- Do not add a global scheduler, remote adapter, replay protocol, UI, or multi-target composition in this plan.
- Preserve optional/legacy state fields and immutable reducer conventions.

---

### Task 1: Write the failing maintenance contract test

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`
- Create: `src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts`

**Interfaces:**

- Consumes: existing Affliction attack fixtures, `createStartedEncounter`, and session condition helpers.
- Produces: failing expectations for the public token and maintenance executor.

- [x] **Step 1: Add the initial token expectation**

Add a Concentration-specific power fixture using `concentracao-aflicao` and assert that a hit with a degree-2 failed save returns `result.concentration` with `1:hero-1` and `2:hero-1` turn keys, while a miss/resisted save/third degree returns `undefined`.

- [x] **Step 2: Add maintenance behavior expectations**

Cover one successful resistance ending conditions, one failed resistance preserving/updating the token, one failed resistance advancing to the next condition degree, no attack roller call, one standard action spent, temporary save modifier consumption, and stale-scene/turn/no-active-condition preflight rejection.

- [x] **Step 3: Run the focused tests to verify RED**

Run:

```bash
npm test -- --run src/modules/power-uses/domain/execute-power-attack-affliction.test.ts src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts
```

Expected: failure because the token, executor, and public export do not exist yet; no production implementation is added before this failure is observed.

### Task 2: Implement the Concentration Affliction token and maintenance executor

**Files:**

- Create: `src/modules/power-uses/domain/execute-concentration-power-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `Power`, `CharacterSavingThrowModifierRequest`, existing Affliction stage/recovery helpers, and encounter turn helpers.
- Produces: `PowerConcentrationAffliction`, `PowerConcentrationAfflictionMaintenanceResult`, `createPowerConcentrationAffliction`, and `executePowerAfflictionConcentrationMaintenance`.

- [x] **Step 1: Add the minimal token factory and validator**

Define the token fields from the spec, validate the specific modifier, effective rank, ids, modifiers, optional character snapshot, and turn keys, then derive `nextMaintenanceTurnKey` with `getNextTurnKey`.

- [x] **Step 2: Publish the token only for an active degree 1–2 result**

In `executePowerAttackWithAffliction`, call the factory after the initial resolution and attach the token only when the specific extra is present, the application has a failed stage, and the resulting active source is below degree 3. Keep existing Secondary/Progressive fields unchanged.

- [x] **Step 3: Implement the maintenance save**

Build a standard `PowerSavingThrowWithSessionRequest` using the token's effect, saved rank, resistance modifiers, and optional character; call `executePowerSavingThrowWithSession`; on success remove related source conditions; on failure call `applyAfflictionStage` with the existing Cumulative modifier and stop returning a token once degree 3 is active.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the focused command from Task 1. Expected: all new and affected Affliction tests pass, with exactly one roller call during maintenance and no attack execution.

### Task 3: Refactor only shared Affliction lookup needed by maintenance

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`
- Test: `src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts`

**Interfaces:**

- Consumes: existing private source-condition lookup.
- Produces: a narrow exported pure lookup reused by the maintenance executor.

- [x] **Step 1: Export the existing source lookup without changing its semantics**

Expose the existing source-filter behavior as `getAfflictionConditions`, preserving the current empty-list behavior for a missing source or participant.

- [x] **Step 2: Replace the duplicate local lookup**

Use the shared lookup in the maintenance executor and keep `removeAfflictionRecoveryConditions` as the existing event-producing removal boundary.

- [x] **Step 3: Run focused regression**

Run:

```bash
npm test -- --run src/modules/power-uses/domain/execute-power-saving-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-affliction.test.ts src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts
```

Expected: all focused tests pass.

### Task 4: Validate, document, commit, and publish

**Files:**

- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Concentration Affliction.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: implementation, fresh test/build output, PDF evidence, and commit hash.
- Produces: published `release/general` slice and synchronized Obsidian knowledge base.

- [x] **Step 1: Run complete verification**

Run, separately and freshly:

```bash
npm test -- --run
npm run type
npm run lint
npx prettier --check src/modules/power-uses/domain/execute-concentration-power-affliction.ts src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-affliction.ts src/modules/power-uses/domain/execute-power-saving-affliction.ts src/modules/power-uses/index.ts docs/superpowers/specs/2026-09-06-concentration-affliction-design.md docs/superpowers/plans/2026-09-06-concentration-affliction.md
npm run build
git -c core.whitespace=cr-at-eol diff --check
```

Record exact file/test counts and the four known legacy lint warnings if they remain.

- [x] **Step 2: Update Obsidian from evidence**

Record PDF p. 149, the distinction between normative rule and implementation inference, changed files, focused/full gates, publication, and explicit limits. Link the new note from index, map, backlog, task list, gaps, and daily journal.

- [x] **Step 3: Commit and push**

```bash
git add src/modules/power-uses/domain/execute-concentration-power-affliction.ts src/modules/power-uses/domain/execute-concentration-power-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-affliction.ts src/modules/power-uses/domain/execute-power-saving-affliction.ts src/modules/power-uses/index.ts docs/superpowers/specs/2026-09-06-concentration-affliction-design.md docs/superpowers/plans/2026-09-06-concentration-affliction.md
git commit -m "feat: support concentration affliction maintenance"
git push origin release/general
```

Expected: `origin/release/general` advances and `origin/main` remains unchanged.

- [ ] **Step 4: Re-read the backlog and select the next executable slice**

Use the updated Obsidian notes and the English PDF to choose the next independent producer; do not start remote storage/reconciliation without an explicit adapter and authorization contract.
