# Cure Disease/Poison Bonus Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Represent and consume the Cure bonus on the next saving throw against disease or poison.

**Architecture:** Store one descriptor-scoped, one-use temporary modifier in `SessionState`; expose an explicit Cure grant operation and a session-aware saving-throw boundary. Existing no-session saving throw APIs remain backward compatible.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-disease-poison-design.md`

## Global Constraints

- Do not mutate input session, encounter, power or request objects.
- Do not apply the bonus to unrelated descriptors or reuse it after consumption.
- Preserve existing `executePowerSavingThrow` behavior for callers without session state.
- Consume the Cure action and per-turn slot exactly once.
- Keep disease/poison application and its consequence table out of this slice.

---

### Task 1: Define the contract with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-disease-poison.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`
- Modify: `src/modules/session-state/domain/session-state.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write the failing tests**

Cover Cure grant, action/turn limit, descriptor matching, one-use removal,
non-matching retention, failed save consumption, wrapper integration and
immutability.

- [x] **Step 2: Run focused tests to verify RED**

Run the new Cure/session/saving-throw tests and confirm the missing operation,
descriptor scope and consumption fail for the intended reasons.

### Task 2: Implement the smallest shared session transition

**Files:**

- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/index.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Create: `src/modules/power-uses/domain/execute-power-saving-throw-with-session.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-consequence.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-table.ts`
- Modify: `src/modules/extra-effort-uses/domain/types.ts`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-power-saving-throw.ts`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-saving-throw.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Add descriptor-scoped one-use modifiers**

Validate/clone descriptor scope and consumption policy, filter descriptors
case/diacritic-insensitively, and expose an atomic immutable consumption helper.

- [x] **Step 2: Add the Cure grant operation**

Validate the Cure profile and participant ids, reject unsupported Area routing,
record the modifier with a fresh id, and consume the shared Cure action slot.

- [x] **Step 3: Add session-aware saving throws and compose consumers**

Collect the applicable modifier before rolling, remove it after resolution,
return the updated session/events, and route all existing consequence
compositors through this boundary, including the extra-effort saving-throw
paths that already receive session state.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the Cure, session, saving-throw and public-barrel tests, including existing
damage/affliction/table regressions.

### Task 3: Verify, document and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-disease-poison/progress.md`

- [x] **Step 1: Run the full verification gate**

Run `npm test`, `npm run type`, `npm run lint`, `npm run build`, targeted
Prettier checks and `git diff --check`; record exact results.

- [x] **Step 2: Update Obsidian and SDD ledger**

Record the book rule, code evidence, consumption invariants, exact test counts,
commit hashes and clean `origin/main` state.

- [x] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): grant Cure disease poison bonus"
```

- [x] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish Cure disease poison ledger"
git push origin release/general
```
