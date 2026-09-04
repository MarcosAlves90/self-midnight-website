# Simultaneous Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tested, immutable domain executor for the `Simultaneous` `Weaken` extra.

**Architecture:** Keep the existing single-trait API stable and add a focused module for the multi-trait contract. The new executor will reuse `executePowerAttack`, the shared object-target guard, temporary-modifier consumption, saving resolution, and `applySessionEvent`; it will only own multi-trait validation and ledger projection.

**Tech Stack:** TypeScript, Vitest, existing session/encounter/power domain modules.

**Spec:** `docs/superpowers/specs/2026-09-04-simultaneous-weaken-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, printed p. 187, as the rule authority.
- Keep `origin/main` untouched; publish to `origin/release/general` only.
- Do not infer trait sets; require explicit `traitIds`.
- Follow TDD: observe a meaningful failing test before production code.
- Preserve immutable session state and existing single-trait behavior.

---

### Task 1: Add red tests for the simultaneous contract

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`
- Reference: `src/modules/power-uses/domain/execute-power-attack-weaken.test.ts`

**Interfaces:**
- Consumes: existing encounter/session fixtures and `Power` modifier shape.
- Produces: executable expectations for `executePowerAttackWithSimultaneousWeaken`.

- [ ] **Step 1: Write the failing tests**

Cover these behaviors with real `EncounterState`/`SessionState` values and injected d20 rolls:

```ts
it("applies one failed-save margin to every selected trait", () => {
  const result = executePowerAttackWithSimultaneousWeaken(
    createStartedEncounter(),
    createSessionState(),
    simultaneousRequest({ traitIds: ["forca", "agilidade"] }),
    vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
  );

  expect(result.status).toBe("weakened");
  expect(result.lostPoints).toBe(6);
  expect(result.weakenedTraits.map((trait) => [trait.traitId, trait.points])).toEqual([
    ["forca", 3],
    ["agilidade", 3],
  ]);
  expect(result.events).toHaveLength(2);
});

it("caps each selected trait independently using the same margin", () => {
  const session = sessionWithWeakenedTraits({ forca: 4 });
  const result = executePowerAttackWithSimultaneousWeaken(
    createStartedEncounter(),
    session,
    simultaneousRequest({ traitIds: ["forca", "agilidade"] }),
    vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12),
  );

  expect(result.lostPoints).toBe(6);
  expect(result.weakenedTraits).toEqual([
    expect.objectContaining({ traitId: "forca", points: 5 }),
    expect.objectContaining({ traitId: "agilidade", points: 3 }),
  ]);
});

it("performs one attack and one resistance roll", () => {
  const rollD20 = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(20);
  const result = executePowerAttackWithSimultaneousWeaken(
    createStartedEncounter(),
    createSessionState(),
    simultaneousRequest({ traitIds: ["forca", "agilidade"] }),
    rollD20,
  );

  expect(result.status).toBe("resisted");
  expect(rollD20).toHaveBeenCalledTimes(2);
  expect(result.events).toEqual([]);
});
```

Also add focused tests for miss, empty/duplicate IDs, missing `amplo`/`simultaneo`, object-only rejection, and all traits capped. Keep fixtures local to this test file.

- [ ] **Step 2: Run the focused test to verify it fails for the missing API**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`

Expected: FAIL because the new executor module/export does not exist yet; no production implementation should be added before this failure is observed.

### Task 2: Implement the focused multi-trait executor

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`

**Interfaces:**
- Consumes: `PowerAttackUseRequest`, `executePowerAttack`, session event projection, `resolveSavingThrow`, shared object-target guard.
- Produces: exported request/result/status types and `executePowerAttackWithSimultaneousWeaken`.

- [ ] **Step 1: Implement validation and the attack gate**

Validate own request fields, non-empty unique `traitIds`, list modifiers, effect `enfraquecer`, and required `amplo`/`simultaneo` modifiers. Run the shared object-target guard before calling `executePowerAttack`; return `miss` without a saving throw when the attack misses.

- [ ] **Step 2: Implement one resistance check and common loss margin**

Consume temporary saving modifiers once, resolve the configured Fortitude/Will save once against `rank + 10`, and derive `margin = max(0, DC - total)`. For each trait ID, read the matching existing ledger entry, cap `margin` at `rank - alreadyLost`, and create an `apply-weakened-trait` event only when that trait gains points.

- [ ] **Step 3: Apply events immutably and preserve ordering**

Apply each event to the state returned by the temporary-modifier consumption in request order. Return the sum of newly lost points, changed traits only, and `capped` if no trait can gain points. Preserve `incuravel`, `progressiva`, source, descriptors, and maximum fields exactly as the existing executor does.

- [ ] **Step 4: Run focused tests to verify green**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`

Expected: all focused tests pass.

### Task 3: Publish the public API

**Files:**
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`

**Interfaces:**
- Consumes: the focused executor.
- Produces: barrel exports for the function, request, result, and status.

- [ ] **Step 1: Add barrel exports**

Export `executePowerAttackWithSimultaneousWeaken` and its four public types without changing existing exports.

- [ ] **Step 2: Add a public-import regression test**

Import the executor from `../index` in a small test assertion and run the focused test file.

- [ ] **Step 3: Commit the implementation**

Run:

```bash
git add src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.ts src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts src/modules/power-uses/index.ts docs/superpowers/specs/2026-09-04-simultaneous-weaken-design.md docs/superpowers/plans/2026-09-04-simultaneous-weaken.md
git commit -m "feat(weaken): support simultaneous traits"
```

### Task 4: Validate and update the knowledge base

**Files:**
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Simultaneous Weaken.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`

**Interfaces:**
- Consumes: test/build/lint results and commit hash.
- Produces: Obsidian evidence note and linked progress ledger.

- [ ] **Step 1: Run the full validation suite**

Run focused tests, `npm test -- --run`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build`, and `git diff --check`. Record exact totals and any pre-existing warnings; do not claim a clean lint if warnings remain.

- [ ] **Step 2: Write the source-backed Obsidian note**

Record the English PDF path/link, Chapter 6 printed p. 188, rule summary, implementation evidence, explicit trait-set limitation, test totals, commit, and wikilinks to the task ledger and powers gap note.

- [ ] **Step 3: Update the task and backlog ledgers**

Move the slice from “em andamento” to “concluídas”, add the commit and validation totals, and link `[[ _Pesquisa - Simultaneous Weaken ]]` using normal Obsidian wikilink spacing (`[[_Pesquisa - Simultaneous Weaken]]`). Keep `origin/main` explicitly untouched.

- [ ] **Step 4: Commit the documentation and push both commits**

```bash
git add "/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Simultaneous Weaken.md" "/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md" "/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md" "/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md"
git commit -m "docs(weaken): finalize simultaneous ledger"
git push origin release/general
```
