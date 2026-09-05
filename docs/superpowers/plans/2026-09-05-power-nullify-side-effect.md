# Power Nullify Side Effect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose a deterministic, serializable adjudication handoff when a Nullify power with the `Side Effect` flaw fails, without inventing the backlash mechanics.

**Architecture:** Keep the common `efeito-colateral` catalog entry unchanged and add a Nullify-specific result contract in the existing executor. Singular, Simultaneous, and Area executions reuse one handoff shape; plural executions aggregate failed target/effect pairs at use level while preserving their existing per-target outcomes.

**Tech Stack:** TypeScript, Vitest, existing power-uses domain/barrel, Markdown SDD and Obsidian notes.

**Spec:** `docs/superpowers/specs/2026-09-05-power-nullify-side-effect-design.md`

## Global Constraints

- Use the English Mutants & Masterminds PDF, Cap. 6, pp. 174 and 198, as the rule authority.
- Do not invent the backlash's damage, condition, save, duration, or narrative outcome.
- Keep validation before action/roller and preserve existing Nullify outcomes and state transitions.
- Publish only to `origin/release/general`; leave `origin/main` untouched.
- Follow TDD: observe RED before production code, then GREEN and regression gates.

---

### Task 1: Contract tests and RED

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-nullify.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

**Interfaces:**

- Consumes: existing singular, Simultaneous, and Area Nullify request fixtures.
- Produces: failing examples for `PowerNullifySideEffectHandoff` and
  `SIDE_EFFECT_NULLIFY_MODIFIER_ID`.

- [x] **Step 1: Add the failing tests**

  Add a flaw fixture with `modifierId: "efeito-colateral"` and tests that
  assert the following exact behavior:

  ```ts
  expect(
    executePowerNullify(missEncounter, sideEffectRequest, () => 1).sideEffect,
  ).toEqual({
    actorId: "hero-1",
    powerId: "nullify-power-1",
    failure: "attack-miss",
    targets: [{ targetId: "villain-1", effectId: "barreira-1" }],
    modifierId: "efeito-colateral",
    adjudication: "pending",
  });
  ```

  Add a failed-opposition assertion with `failure: "opposition"`, a success
  assertion with no `sideEffect` property, a Simultaneous assertion that
  aggregates only `not-nullified` effects, and an Area assertion that excludes
  `unaffected` and `not-selected` targets. Add a public-barrel assertion that
  `SIDE_EFFECT_NULLIFY_MODIFIER_ID` equals `"efeito-colateral"`.

- [x] **Step 2: Run the focused tests and verify RED**

  Run:

  ```bash
  npm test -- --run src/modules/power-uses/domain/execute-power-nullify.test.ts src/modules/power-uses/index.test.ts
  ```

  Expected: the new assertions fail because the result contract and public
  constant do not exist; existing Nullify tests continue to pass.

### Task 2: Minimal runtime handoff

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-nullify.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `PowerNullifyUseRequest`, `PowerNullifySimultaneousUseRequest`,
  `PowerNullifyAreaUseRequest` and their existing outcomes.
- Produces: exported `PowerNullifySideEffectHandoff`, optional `sideEffect`
  fields on the three use-level results, and
  `SIDE_EFFECT_NULLIFY_MODIFIER_ID`.

- [x] **Step 1: Add the shared type and modifier constant**

  Define:

  ```ts
  export interface PowerNullifySideEffectHandoff {
    actorId: string;
    powerId: string;
    failure: "attack-miss" | "opposition";
    targets: readonly { targetId: string; effectId: string }[];
    modifierId: "efeito-colateral";
    adjudication: "pending";
  }
  ```

  Add `sideEffect?: PowerNullifySideEffectHandoff` to singular,
  Simultaneous-use, and Area-use results. Export the type and
  `SIDE_EFFECT_NULLIFY_MODIFIER_ID` through the public barrel.

- [x] **Step 2: Implement one pure handoff helper**

  Add a helper that receives the `PowerAttackUseRequest`, failure kind, and
  ordered target/effect pairs. Return `undefined` unless the power has
  `efeito-colateral` applied to `nulificar`; otherwise return the exact
  serializable handoff from the spec.

- [x] **Step 3: Wire singular and plural failures**

  In singular, attach the handoff to attack misses and failed oppositions. In
  Simultaneous, attach all explicit effects on attack miss and only
  `not-nullified` effects after per-effect resolution. In Area, derive the
  ordered failed pairs from the already-built target results and attach one
  use-level handoff. Do not change `counter`, concentration, randomized
  handoffs, action consumption, or encounter/session objects.

- [x] **Step 4: Run focused GREEN tests**

  Run the focused command from Task 1. Expected: all focused tests pass,
  including the new handoff cases and all existing Nullify behavior.

### Task 3: Verification, documentation, and publication

**Files:**

- Modify: Obsidian `6.1 [AI SYSTEM]` research, index, coverage, gap, backlog,
  task, and diary notes.
- Modify: `docs/superpowers/specs/2026-09-05-power-nullify-side-effect-design.md`
  and this plan with evidence and hashes.

**Interfaces:**

- Consumes: the source evidence, implementation result, and fresh gate output.
- Produces: a concluded research trail and commits on
  `origin/release/general`.

- [x] **Step 1: Run the complete verification gate**

  Run:

  ```bash
  npm test -- --run
  npm run type
  npm run lint
  npm run build
  npx prettier --check src/modules/power-uses/domain/execute-power-nullify.ts src/modules/power-uses/domain/execute-power-nullify.test.ts src/modules/power-uses/index.ts src/modules/power-uses/index.test.ts docs/superpowers/specs/2026-09-05-power-nullify-side-effect-design.md docs/superpowers/plans/2026-09-05-power-nullify-side-effect.md
  git -c core.whitespace=cr-at-eol diff --check
  ```

  Record exact counts, warnings, and the two commits in the plan and vault.

- [x] **Step 2: Commit and push implementation**

  ```bash
  git add src/modules/power-uses/domain/execute-power-nullify.ts src/modules/power-uses/domain/execute-power-nullify.test.ts src/modules/power-uses/index.ts src/modules/power-uses/index.test.ts
  git commit -m "feat(power-uses): expose Nullify Side Effect handoff"
  git push origin release/general
  ```

* [x] **Step 3: Commit and push SDD/plan**

  ```bash
  git add docs/superpowers/specs/2026-09-05-power-nullify-side-effect-design.md docs/superpowers/plans/2026-09-05-power-nullify-side-effect.md
  git commit -m "docs(power-uses): record Nullify Side Effect design"
  git push origin release/general
  ```

- [x] **Step 4: Verify publication and clean tree**

  Run:

  ```bash
  git status --short --branch
  git log -2 --oneline --decorate
  git branch -r --contains HEAD
  git rev-parse origin/main
  git rev-parse origin/release/general
  ```

  Expected: clean `release/general` tracking `origin/release/general`, HEAD
  contained only by the release remote, and `origin/main` unchanged.

## Evidence

- RED: 6 failures caused by the missing handoff and public export; 120 prior
  tests remained green.
- GREEN: 126 focused tests passed (84 executor and 42 barrel tests).
- Regression: 178 test files / 1,443 tests passed.
- Gates: typecheck passed; lint reported 0 errors and 4 pre-existing warnings;
  build generated 18/18 pages; Prettier and diff check passed.
- Implementation publication: `0ebc46f` on `origin/release/general`;
  `origin/main` remains untouched.
- Documentation publication: `87ff2e2` on `origin/release/general`.
- Publication verification: final release branch and remote state were checked
  after the documentation closeout; `origin/main` remained unchanged.
