# Weakened attack ability projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Project active session `Weakened` losses from `LUT` and `DES` into the common power attack check.

**Architecture:** Preserve the existing condition/prone collector and add a
small ability-specific projection beside it. A full attack-modifier composer
will concatenate the new ability modifiers before the existing modifiers, and
the common power attack executor will consume that composer.

**Tech Stack:** TypeScript, Vitest, existing session-state and power-uses
domain modules, Prettier, ESLint, TypeScript compiler, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-06-weakened-attack-ability-design.md`

## Global Constraints

- Use `getWeakenedTraitPoints` as the only source of active session losses.
- Map only `close` → `LUT` and `ranged` → `DES`; `other` has no ability projection.
- Preserve existing condition/prone modifier ordering after the new ability modifiers.
- Do not infer ability identity from labels, translations, effect names, `components`, action type, or `checkTrait`.
- Do not mutate `SessionState` or `CharacterDocument`.
- Do not implement `Debilitated` consequences, rank clamping, recovery, replay, audit, UI, or direct non-session attack callers in this plan.
- Run focused tests, the full test suite, typecheck, lint, formatting, build, and `git diff --check` before publication.

---

### Task 1: Add and consume the session attack ability projection

**Files:**

- Modify: `src/modules/session-state/domain/session-attack-modifiers.ts`
- Modify: `src/modules/session-state/index.ts`
- Test: `src/modules/session-state/domain/session-attack-modifiers.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack.test.ts`

**Interfaces:**

- Consumes: `SessionState`, `SessionAttackModifierRequest`, and
  `getWeakenedTraitPoints(session, participantId, traitId)`.
- Produces: `collectSessionAttackAbilityModifiers(session, request)` and
  `collectSessionAttackModifiers(session, request)` from the session-state
  public barrel; `executePowerAttack` uses the full composer.

- [x] **Step 1: Write failing unit tests for close and ranged ability losses**

Add session fixtures that apply `apply-weakened-trait` to `LUT` or `DES`, then
assert the wished-for API:

```ts
expect(
  collectSessionAttackAbilityModifiers(
    sessionWithLoss("hero-1", "LUT", 2),
    request({ range: "close" }),
  ),
).toEqual([{ label: "Luta enfraquecida", value: -2 }]);

expect(
  collectSessionAttackAbilityModifiers(
    sessionWithLoss("hero-1", "DES", 3),
    request({ range: "ranged" }),
  ),
).toEqual([{ label: "Destreza enfraquecida", value: -3 }]);
```

Also cover participant/trait isolation, `other`, zero loss, accumulation, and
non-mutation. Keep assertions on returned behavior rather than implementation
details.

- [x] **Step 2: Run the focused session attack tests and verify RED**

Run:

```bash
npm test -- --run src/modules/session-state/domain/session-attack-modifiers.test.ts
```

Expected: the new imports or calls fail because the ability projection and
full composer do not exist yet; existing prone/condition tests remain green.

- [x] **Step 3: Implement the minimal ability projection and full composer**

In `session-attack-modifiers.ts`:

```ts
export function collectSessionAttackAbilityModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  const abilityId =
    request.range === "close"
      ? "LUT"
      : request.range === "ranged"
        ? "DES"
        : undefined;
  if (abilityId === undefined) return [];

  const weakened = getWeakenedTraitPoints(
    session,
    request.attackerId,
    abilityId,
  );
  return weakened === 0
    ? []
    : [
        {
          label:
            abilityId === "LUT" ? "Luta enfraquecida" : "Destreza enfraquecida",
          value: -weakened,
        },
      ];
}

export function collectSessionAttackModifiers(
  session: SessionState,
  request: SessionAttackModifierRequest,
): readonly CheckModifier[] {
  return [
    ...collectSessionAttackAbilityModifiers(session, request),
    ...collectSessionAttackConditionModifiers(session, request),
  ];
}
```

Keep `collectSessionAttackConditionModifiers` unchanged except for imports
needed by the new functions. Export the full composer through
`src/modules/session-state/index.ts`.

- [x] **Step 4: Run the focused session attack tests and verify GREEN**

Run the same command from Step 2. Expected: all new and existing tests pass.

- [x] **Step 5: Write the failing common power attack integration test**

Extend the existing `execute-power-attack.test.ts` session fixture with a
`LUT` loss and assert that the common execution check contains the derived
modifier, for example:

```ts
expect(result.execution.resolution.check.request.modifiers).toContainEqual({
  label: "Luta enfraquecida",
  value: -2,
});
```

Run:

```bash
npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts
```

Expected: the new assertion fails because the executor still calls the
condition-only composer.

- [x] **Step 6: Switch the common executor to the full composer**

Replace only the import and call in `executePowerAttack` so the existing
request, `checkTrait`, Homing behavior, and session action guard stay intact:

```ts
import {
  collectSessionAttackModifiers,
  type SessionAttackRange,
  type SessionState,
} from "../../session-state";

const sessionModifiers =
  session === undefined
    ? []
    : collectSessionAttackModifiers(session, {
        attackerId: request.actorId,
        targetId: request.targetId,
        range: getSessionAttackRange(effect.range),
        ...(request.checkTrait === undefined
          ? {}
          : { checkTrait: request.checkTrait }),
      });
```

- [x] **Step 7: Run focused integration tests and verify GREEN**

Run:

```bash
npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts
```

Expected: the new integration test and the complete existing power attack
file pass.

- [x] **Step 8: Run the full verification gate**

Run sequentially:

```bash
npm test -- --run
npm run type
npm run lint
npx prettier --check src/modules/session-state/domain/session-attack-modifiers.ts src/modules/session-state/domain/session-attack-modifiers.test.ts src/modules/session-state/index.ts src/modules/power-uses/domain/execute-power-attack.ts src/modules/power-uses/domain/execute-power-attack.test.ts docs/superpowers/specs/2026-09-06-weakened-attack-ability-design.md docs/superpowers/plans/2026-09-06-weakened-attack-ability.md
npm run build
git diff --check
```

Record exact pass counts and any pre-existing warnings in the Obsidian
ledger; do not claim a clean gate if a command fails.

- [x] **Step 9: Update the Obsidian research ledger**

Add a structured note with the five required sections: book rule, current-code
evidence, implementation, uncertainty, and residual backlog. Update `README`,
the index, coverage map, relevant combat/power gap notes, prioritized backlog,
and `_Tarefas - Desenvolvimento M&M.md` with the note wikilinks, validation
counts, and the implementation/documentation commit hashes.

- [x] **Step 10: Commit and push the completed slice**

Use a Conventional Commit on `release/general`:

```bash
git add src/modules/session-state/domain/session-attack-modifiers.ts src/modules/session-state/domain/session-attack-modifiers.test.ts src/modules/session-state/index.ts src/modules/power-uses/domain/execute-power-attack.ts src/modules/power-uses/domain/execute-power-attack.test.ts docs/superpowers/specs/2026-09-06-weakened-attack-ability-design.md docs/superpowers/plans/2026-09-06-weakened-attack-ability.md
git commit -m "feat(session): project weakened attack abilities"
git push origin release/general
```

Result: implementation and review coverage were published as `0ffdd4d` on
`origin/release/general`; the working tree was clean and `origin/main`
remained unchanged.
