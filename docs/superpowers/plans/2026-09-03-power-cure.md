# Power Cure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Execute the catalogued `cura` power against session damage conditions using the existing encounter action and check primitives.

**Architecture:** Add a focused `power-uses` executor that resolves the effective power profile, performs one explicit Cure check, consumes the declared encounter action, and applies session removal events only after a successful check. Recovery selection is local and ordered; extras and unsupported target types remain explicit future contracts.

**Tech Stack:** TypeScript, Vitest, existing `check-resolution`, `encounter-state`, `session-state`, `powers`, and `combat-actions` modules.

**Spec:** `docs/superpowers/specs/2026-09-03-power-cure-design.md`

## Global Constraints

- Validate and resolve the `cura` effect through `getPowerEffectProfile`.
- Use the effective power rank as the `Cura` check modifier and CD 10.
- Consume the caller-declared encounter action and preserve action/session immutability.
- Recover only known Dano conditions and `damage-resistance` penalties; do not infer extras.

---

### Task 1: Define Cure use behavior through failing tests

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

**Interfaces:**
- Consumes: existing `Power`, `EncounterState`, `SessionState`, `SessionEvent`, `rollD20`, and `applySessionEvent` contracts.
- Produces: `PowerCureRule`, `PowerCureUseRequest`, `PowerCureUseResult`, and `executePowerCure` from the public barrel.

- [x] **Step 1: Write focused failing tests**

Cover these behaviors:

```ts
it("uses the effective Cure rank and removes Moribundo on the first success", () => {
  const result = executePowerCure(encounter, session, request, () => 5);
  expect(result.resolution.modifierTotal).toBe(5);
  expect(result.resolution.target).toEqual({ label: "CD de Cura", value: 10, kind: "cd" });
  expect(result.healed).toBe(1);
  expect(result.events).toEqual([{ type: "remove-condition", participantId: "hero-2", conditionInstanceId: "moribund-1" }]);
  expect(result.encounter.actionsByParticipant["hero-1"].standard).toBe(0);
});

it("removes the worst damage conditions before damage-resistance penalties", () => {
  const result = executePowerCure(encounter, sessionWithDamageAndPenalty, { ...request, power: rankFiveCure }, () => 10);
  expect(result.healed).toBe(2);
  expect(result.session.participants["hero-2"].conditions.map(({ conditionId }) => conditionId)).toEqual(["tonto"]);
  expect(result.session.participants["hero-2"].temporaryModifiers).toHaveLength(1);
});

it("consumes the action but leaves session unchanged after a failed Cure check", () => {
  const result = executePowerCure(encounter, session, request, () => 1);
  expect(result.healed).toBe(0);
  expect(result.events).toEqual([]);
  expect(result.session).toEqual(session);
});

it("allows self-Cure when the actor can spend the action", () => {
  const result = executePowerCure(encounter, selfCureSession, { ...request, targetId: "hero-1" }, () => 5);
  expect(result.healed).toBe(1);
});

it("rejects a non-Cure effect before rolling", () => {
  const rollD20 = vi.fn(() => 20);
  expect(() => executePowerCure(encounter, session, { ...request, rule: { ...request.rule, effectId: "dano" } }, rollD20)).toThrow("power cure must use cura effect");
  expect(rollD20).not.toHaveBeenCalled();
});

it("does not mutate power, encounter, session, or request", () => {
  const before = structuredClone({ encounter, session, request });
  executePowerCure(encounter, session, request, () => 5);
  expect({ encounter, session, request }).toEqual(before);
});
```

Use a real started encounter and session events. Add a public-barrel regression that calls the exported operation with a minimal rank-one Cure power.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because the operation and public types do not exist yet.

### Task 2: Implement ordered Cure execution

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**
- Consumes: `PowerCureUseRequest`, `getPowerEffectProfile`, `resolveCheck`, `consumeEncounterAction`, `collectTemporaryModifiers`, and `applySessionEvent`.
- Produces: `executePowerCure(encounter, session, request, rollD20?)` returning `PowerCureUseResult`.

- [x] **Step 1: Validate request and resolve the effective effect**

Require own properties `power`, `actorId`, `targetId`, `rule`, and `modifiers`; validate non-empty ids and arrays. Resolve the effect profile from `rule.effectId`, then reject unless `effect.effectId === "cura"`. Validate the target has at least one recoverable Dano condition or a `damage-resistance` penalty before rolling; reject Morto as unsupported without Ressurreição.

- [x] **Step 2: Resolve the Cure check**

Build and roll:

```ts
const resolution = rollCheck(
  {
    kind: "pericia",
    modifiers: [{ label: "Cura", value: effect.rank }, ...request.modifiers],
    target: { label: "CD de Cura", value: 10, kind: "cd" },
  },
  rollD20,
);
```

- [x] **Step 3: Consume the encounter action**

Call `consumeEncounterAction(encounter, request.actorId, request.rule.actionType)` after resolution, preserving the established combat-action contract and returning its `action` plus derived `encounter`.

- [x] **Step 4: Apply success recovery in order**

For a failed check return the derived encounter, original session, `healed: 0`, and no events. For a success, select up to `resolution.degree` conditions in severity order excluding `morto`; then select remaining `damage-resistance` saving modifiers. Apply each removal event with `applySessionEvent` and return the resulting session and event list.

- [x] **Step 5: Export the operation and types**

Export the function and three public types from `src/modules/power-uses/index.ts` without changing existing contracts.

- [x] **Step 6: Run focused tests to verify GREEN**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/index.test.ts`

Expected: all focused tests pass.

### Task 3: Verify, document, and publish the slice

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-power-cure/progress.md`

- [ ] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, `npx prettier --check src/modules/power-uses/domain/execute-power-cure.ts src/modules/power-uses/domain/execute-power-cure.test.ts`, `npm run build`, and `git diff --check`.

- [ ] **Step 2: Update the Obsidian evidence trail**

Record the book rule, rank/CD policy, action/session behavior, ordered recovery, extras left open, focused/full test counts, commit hashes, and remaining gaps. Keep `Cura` distinct from `Tratamento` and update the coverage row from “Tratamento/Cura” to “Cura extras/recuperação completa”.

- [ ] **Step 3: Mark the SDD artifacts complete**

Update checkboxes and ledger with exact command outcomes. Record pre-existing lint warnings honestly.

- [ ] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses docs/superpowers/specs/2026-09-03-power-cure-design.md docs/superpowers/plans/2026-09-03-power-cure.md
git commit -m "feat(power-uses): resolve cure effects"
```

- [ ] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-power-cure/progress.md
git add docs/superpowers/plans/2026-09-03-power-cure.md docs/superpowers/specs/2026-09-03-power-cure-design.md
git commit -m "docs: finalize power cure ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.
