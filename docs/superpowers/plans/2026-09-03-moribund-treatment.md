# Moribund Treatment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Represent a trained character's explicit Treatment check that stabilizes another moribund participant.

**Architecture:** Add one pure application operation to `combat-consequences`. It delegates the character's fixed `TRATAMENTO` skill check to the existing skill-resolution module, then applies the existing session event primitive only on success. No random roll, action budget, or UI state is hidden inside session advancement.

**Tech Stack:** TypeScript, Vitest, existing `session-state`, `skill-resolution`, `combat-consequences` modules.

**Spec:** `docs/superpowers/specs/2026-09-03-moribund-treatment-design.md`

## Global Constraints

- Use the existing `resolveCharacterSkillCheck` path and fixed skill id `TRATAMENTO`.
- Use CD 15 and pass caller-supplied circumstance modifiers without inventing implicit penalties.
- Preserve immutability and emit auditable `SessionEvent` values.
- Keep the operation independent of UI, Firebase, persistence, action budgets, and automatic round scheduling.

---

### Task 1: Define the public contract through failing tests

**Files:**
- Create: `src/modules/combat-consequences/domain/execute-moribund-treatment.test.ts`
- Modify: `src/modules/combat-consequences/index.ts`
- Modify: `src/modules/combat-consequences/index.test.ts`

**Interfaces:**
- Consumes: existing `SessionState`, character `Skill`/`Attribute`, `D20Roller`, and `applySessionEvent` behavior.
- Produces: `MoribundTreatmentRequest`, `MoribundTreatmentResult`, `MoribundTreatmentStatus`, and `executeMoribundTreatment` exported from the module barrel.

- [x] **Step 1: Write the failing domain tests**

Cover these behaviors in the new test file:

```ts
it("stabilizes another moribund participant after a successful Treatment check", () => {
  const result = executeMoribundTreatment(session, request, () => 15);
  expect(result.status).toBe("stabilized");
  expect(result.resolution.skill.check.outcome).toBe("success");
  expect(result.events).toEqual([{ type: "remove-condition", participantId: "hero-2", conditionInstanceId: "moribund-1" }]);
  expect(result.session.participants["hero-2"].conditions).toEqual([]);
});

it("leaves Moribundo unchanged after a failed Treatment check", () => {
  const result = executeMoribundTreatment(session, request, () => 1);
  expect(result.status).toBe("continues");
  expect(result.events).toEqual([]);
  expect(result.session).toEqual(session);
});

it("rejects self-treatment before rolling", () => {
  const rollD20 = vi.fn(() => 20);
  expect(() => executeMoribundTreatment(session, { ...request, actorId: "hero-2" }, rollD20)).toThrow("cannot stabilize self");
  expect(rollD20).not.toHaveBeenCalled();
});

it("rejects an untrained Treatment skill before rolling", () => {
  const rollD20 = vi.fn(() => 20);
  expect(() => executeMoribundTreatment(session, { ...request, skills: [{ ...treatmentSkill, value: 0 }] }, rollD20)).toThrow("skill requires training");
  expect(rollD20).not.toHaveBeenCalled();
});

it("keeps non-Moribundo state and inputs immutable", () => {
  const before = structuredClone(session);
  executeMoribundTreatment(session, request, () => 15);
  expect(session).toEqual(before);
});
```

Use real session events and character data; only the d20 function is deterministic test input. Add one public-barrel test that invokes the operation through `.`.

- [x] **Step 2: Run the focused test to verify RED**

Run: `npm test -- --run src/modules/combat-consequences/domain/execute-moribund-treatment.test.ts src/modules/combat-consequences/index.test.ts`

Expected: FAIL because the operation and public types do not exist yet.

### Task 2: Implement the smallest pure operation

**Files:**
- Create: `src/modules/combat-consequences/domain/execute-moribund-treatment.ts`
- Modify: `src/modules/combat-consequences/index.ts`

**Interfaces:**
- Consumes: `MoribundTreatmentRequest` and existing `resolveCharacterSkillCheck`.
- Produces: `executeMoribundTreatment(session, request, rollD20?)` returning `MoribundTreatmentResult`.

- [x] **Step 1: Implement request and session validation**

Require own properties `actorId`, `targetId`, `skills`, and `attributes`; accept optional `modifiers`. Require non-empty ids, arrays for skills/attributes/modifiers, distinct actor/target ids, both participants present, and a target condition with `conditionId === "moribundo"`. Do all checks before calling the resolver.

- [x] **Step 2: Delegate the fixed Treatment check**

Call:

```ts
resolveCharacterSkillCheck(
  {
    skillId: "TRATAMENTO",
    skills: request.skills,
    attributes: request.attributes,
    modifiers: request.modifiers,
    target: { label: "CD de Tratamento", value: 15, kind: "cd" },
  },
  rollD20,
);
```

- [x] **Step 3: Apply only the success event**

On `resolution.skill.check.outcome === "failure"`, return `continues`, original session, and no events. On success, create one `remove-condition` event for the selected Moribundo instance, apply it with `applySessionEvent`, and return `stabilized` with that event.

- [x] **Step 4: Export the operation and types**

Export the function and three types from `src/modules/combat-consequences/index.ts` without changing existing exports.

- [x] **Step 5: Run focused tests to verify GREEN**

Run: `npm test -- --run src/modules/combat-consequences/domain/execute-moribund-treatment.test.ts src/modules/combat-consequences/index.test.ts`

Expected: all focused tests pass.

### Task 3: Verify, document, and publish the slice

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_blue` only if a project-specific note is needed; otherwise do not touch it.
- Modify: `docs/superpowers/specs/2026-09-03-moribund-treatment-design.md`
- Modify: `docs/superpowers/plans/2026-09-03-moribund-treatment.md`
- Create/Modify: `.superpowers/sdd/2026-09-03-moribund-treatment/progress.md`

- [x] **Step 1: Run the full verification gate**

Run, sequentially: `npm test`, `npm run type`, `npm run lint`, `npx prettier --check src/modules/combat-consequences/domain/execute-moribund-treatment.ts src/modules/combat-consequences/domain/execute-moribund-treatment.test.ts`, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update the Obsidian evidence trail**

Add a dated section to the domain gap note and update the coverage map/backlog/diary to record: book rule, `executeMoribundTreatment`, explicit modifier policy, tests, commit hash, and remaining automatic round scheduling/Cura/log/persistence/UI gaps. Keep the five-part evidence separation and wikilinks.

- [x] **Step 3: Mark the SDD artifacts complete**

Change completed checkboxes and record exact commands/results in the ledger; do not claim coverage that was not measured.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/combat-consequences docs/superpowers/specs/2026-09-03-moribund-treatment-design.md docs/superpowers/plans/2026-09-03-moribund-treatment.md
git commit -m "feat(combat): stabilize moribund targets with treatment"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add .superpowers/sdd docs/superpowers/plans/2026-09-03-moribund-treatment.md docs/superpowers/specs/2026-09-03-moribund-treatment-design.md
git commit -m "docs: finalize moribund treatment ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.
