# Concentration Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add explicit standard-action maintenance for the `Concentration` extra on `Weaken`.

**Architecture:** Extend the existing weakened-trait ledger with an optional active marker and add a focused maintenance executor. Reuse the current saving/action boundary and shared weaken-resolution helpers, keeping the generic duration flaw and single-trait attack contract stable.

**Tech Stack:** TypeScript, Vitest, existing encounter/session/power domains.

**Spec:** `docs/superpowers/specs/2026-09-04-concentration-weaken-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, printed p. 187, as the source for Concentration Weaken.
- Use `concentracao-enfraquecer` for the `+1 PP/rank` extra; do not repurpose generic `concentracao`.
- Consume exactly one `standard` action per maintenance call and never roll an attack during maintenance.
- Preserve the optional-field compatibility of existing `WeakenedTrait` states.
- Publish only to `origin/release/general`; leave `origin/main` untouched.
- Follow TDD and observe a failing test before production code.

---

### Task 1: Add red tests for concentration maintenance

**Files:**
- Create: `src/modules/power-uses/domain/execute-concentration-power-weaken.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`
- Modify: `src/lib/powers/modifiers.test.ts`

**Interfaces:**
- Consumes: existing attack/session fixtures and the catalog's `Modifier` shape.
- Produces: expectations for the new marker, catalog entry, maintenance save, and action usage.

- [ ] **Step 1: Write the failing tests**

Cover these behaviors:

```ts
it("marks an initial failed Weaken as concentration-active", () => {
  const result = executePowerAttackWithWeaken(
    createStartedEncounter(),
    createSessionState(),
    concentrationAttackRequest(),
    vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
  );

  expect(result.weakenedTrait).toEqual(
    expect.objectContaining({ concentration: true }),
  );
});

it("maintains Concentration Weaken with one save and one standard action", () => {
  const session = sessionWithConcentrationTrait();
  const encounter = createStartedEncounter();
  const rollD20 = vi.fn(() => 10);

  const result = executeConcentrationPowerWeaken(
    encounter,
    session,
    concentrationRequest(),
    rollD20,
  );

  expect(result.status).toBe("maintained");
  expect(result.lostPoints).toBe(5);
  expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
  expect(rollD20).toHaveBeenCalledTimes(1);
});

it("ends concentration after a successful resistance without restoring points", () => {
  const result = executeConcentrationPowerWeaken(
    createStartedEncounter(),
    sessionWithConcentrationTrait(),
    concentrationRequest(),
    () => 20,
  );

  expect(result.status).toBe("ended");
  expect(result.weakenedTrait).not.toHaveProperty("concentration");
  expect(result.weakenedTrait.points).toBe(1);
});
```

Also cover missing active marker, no attack roll, capped failure, temporary modifier consumption, object guard, and the effect-specific catalog entry with `type: "extra"`, `costPerRank: 1`, and `appliesTo: ["enfraquecer"]`.

- [ ] **Step 2: Run the focused tests to verify they fail**

Run: `npm test -- --run src/modules/power-uses/domain/execute-concentration-power-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-weaken.test.ts src/lib/powers/modifiers.test.ts`

Expected: FAIL because the new executor and `concentration` contract are absent.

### Task 2: Implement the ledger marker and maintenance executor

**Files:**
- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Create: `src/modules/power-uses/domain/execute-concentration-power-weaken.ts`

**Interfaces:**
- Consumes: `WeakenedTrait`, `executeSavingThrow`, `getWeaken*` helpers, and `consumeTemporaryModifiersForCheck`.
- Produces: `executeConcentrationPowerWeaken` plus request/result/status types.

- [ ] **Step 1: Add optional runtime-validated marker**

Add `concentration?: boolean` to `WeakenedTrait`; enforce own-property and boolean validation; add the marker when the initial executor finds `concentracao-enfraquecer`.

- [ ] **Step 2: Implement maintenance validation and action boundary**

Validate IDs/fields, require the effect and modifier, locate the active linked ledger entry, consume matching temporary save modifiers, and call `executeSavingThrow` with `actionType: "standard"` and the existing save/CD helpers. This call must be the only roller invocation and must return its encounter action.

- [ ] **Step 3: Implement end/maintain/cap transitions**

On a resisted save, remove only `concentration`; on a failed save, apply the capped margin and preserve the marker; when no points remain, return `capped` without an apply event. Append session events immutably and leave the original session/encounter unchanged.

- [ ] **Step 4: Run focused tests to verify green**

Run the focused command from Task 1. Expected: all new and legacy Weaken tests pass.

### Task 3: Add the effect-specific catalog contract and public API

**Files:**
- Modify: `src/lib/powers/modifiers.ts`
- Modify: `src/lib/powers/modifiers.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/domain/execute-concentration-power-weaken.test.ts`

**Interfaces:**
- Consumes: existing catalog partitioning and power-uses barrel conventions.
- Produces: public maintenance executor/types and a correctly priced modifier.

- [ ] **Step 1: Add `concentracao-enfraquecer`**

Define it as an extra with `costPerRank: 1`, `appliesTo: ["enfraquecer"]`, and a description that states one standard-action maintenance save with no new attack.

- [ ] **Step 2: Export the executor and types**

Export `executeConcentrationPowerWeaken`, `ConcentrationPowerWeakenRequest`, `ConcentrationPowerWeakenResult`, and `ConcentrationPowerWeakenStatus` without altering existing exports.

- [ ] **Step 3: Run focused, type, and format checks**

Run: `npm test -- --run src/modules/power-uses/domain/execute-concentration-power-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-weaken.test.ts src/lib/powers/modifiers.test.ts`, `npm run type`, and `npx prettier --check` on changed source files.

- [ ] **Step 4: Commit implementation**

```bash
git add src/modules/session-state/domain/types.ts src/modules/session-state/domain/session-state.ts src/modules/power-uses/domain/execute-power-attack-weaken.ts src/modules/power-uses/domain/execute-concentration-power-weaken.ts src/modules/power-uses/domain/execute-concentration-power-weaken.test.ts src/modules/power-uses/index.ts src/lib/powers/modifiers.ts src/lib/powers/modifiers.test.ts
git commit -m "feat(weaken): support concentration maintenance"
```

### Task 4: Validate and update Obsidian

**Files:**
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Concentration Weaken.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`

**Interfaces:**
- Consumes: full validation output and commit hash.
- Produces: source-backed research note and linked progress entries.

- [ ] **Step 1: Run full validation**

Run `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check` on changed source, `npm run build`, and `git diff --check`; record exact results and pre-existing warnings.

- [ ] **Step 2: Write the Obsidian evidence note**

Record PDF/link, Chapter 6 p. 187, modifier-ID decision, marker/action invariants, code paths, tests, commit, compatibility, and non-goals with wikilinks.

- [ ] **Step 3: Update task/backlog/gap ledgers**

Move Concentration Weaken to completed, set the next investigation to a source-backed pending gap, and link the new note from the index-compatible gap pages.

- [ ] **Step 4: Commit documentation plan corrections if any and push**

```bash
git add docs/superpowers/specs/2026-09-04-concentration-weaken-design.md docs/superpowers/plans/2026-09-04-concentration-weaken.md
git commit -m "docs(weaken): finalize concentration ledger"
git push origin release/general
```
