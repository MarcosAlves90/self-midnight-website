# Cure Perception-Range Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicit, unit-tested execution boundary for ranged Cure with the Perception modifier.

**Architecture:** Add a small wrapper beside the existing Cure executors. It validates the effective `distancia` profile, the catalog's `percepcao-extra` modifier and explicit scene evidence, then delegates to the existing unitary Cure resolver so action accounting, once-per-turn use, recovery and Energizante remain single sources of truth.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-perception-design.md`

## Global Constraints

- Do not infer visibility, sensors, coverage, line of effect, distance or authorization.
- Do not add an attack roll or a second encounter action.
- Preserve the existing unitary Cure, retry, Area and automatic stabilization contracts.
- Keep unsupported combinations explicit instead of silently applying partial semantics.

---

### Task 1: Define the Perception contract with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write the failing test**

Cover successful perceived-target healing with one roller and one action,
rejection of close range before rolling, rejection of a ranged Cure without
`percepcao-extra`, rejection of `targetPerceived: false`, once-per-turn
enforcement before a second roller, immutability, and public barrel exposure.

- [x] **Step 2: Run the focused test to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because `executePowerCureAtPerception` and its contract do not
exist yet.

### Task 2: Implement the minimal Perception delegation

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Add the explicit request/result types**

Define the `perception` evidence object with the literal `targetPerceived:
true`, and define a result that exposes the evidence while retaining the
existing `PowerCureUseResult` fields.

- [x] **Step 2: Validate and delegate**

Require effective range `distancia` plus `percepcao-extra`, reject unsupported special combinations,
check the existing once-per-turn guard before the first roller, and delegate
the actual Cure resolution to `executePowerCureInternal` with the normal action
consumer.

- [x] **Step 3: Run the focused test to verify GREEN**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts src/modules/power-uses/index.test.ts`

Expected: PASS with no touch attack or second action.

### Task 3: Verify, document and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-perception/progress.md`

- [x] **Step 1: Run the full verification gate**

Run `npm test`, `npm run type`, `npm run lint`, `npm run build`, targeted
Prettier checks and `git diff --check`; record exact results in the ledger.

- [x] **Step 2: Update Obsidian and SDD ledger**

Record the source rule, code evidence, invariants, explicit limits, test counts,
commit hashes and the fact that `origin/main` remains unchanged.

- [x] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): support Perception-range Cure"
```

- [x] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish Perception-range Cure ledger"
git push origin release/general
```
