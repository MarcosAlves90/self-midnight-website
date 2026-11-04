# Empathetic Cure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Empático Cure flaw apply only the conditions actually removed from another target.

**Architecture:** Keep recovery selection in `execute-power-cure.ts`, return the selected condition instances from the existing recovery helper, and append actor backlash through normal `applySessionEvent` transitions. Add the missing catalog definition so authoring and runtime use share the same modifier ID.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-empathetic-design.md`

## Global Constraints

- Do not mutate input session, encounter or request objects.
- Do not copy temporary resistance penalties as conditions.
- Do not duplicate Energizante fatigue backlash.
- Reject unsupported Empático combinations explicitly.
- Preserve the existing once-per-turn and one-action contracts.

---

### Task 1: Define Empático behavior with failing tests

**Files:**

- Create: `src/modules/power-uses/domain/execute-power-cure-empathetic.test.ts`
- Create: `src/lib/powers/modifiers.test.ts`

- [x] **Step 1: Write the failing tests**

Cover successful backlash for a removed condition, partial-degree copying,
self-Cure without backlash, failed Cure without backlash, resistance-penalty
recovery without condition copying, unsupported special combination, and catalog
exposure of `empatico` as a Cure flaw.

- [x] **Step 2: Run the focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-empathetic.test.ts src/lib/powers/modifiers.test.ts`

Expected: FAIL because Empático is not in the catalog and Cure does not apply
the actor backlash.

### Task 2: Implement the smallest shared recovery transition

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Verify: `src/modules/power-uses/domain/execute-power-cure-area.test.ts`
- Verify: `src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts`
- Verify: `src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/lib/powers/modifiers.ts`

- [x] **Step 1: Track recovered condition instances**

Extend the existing recovery result with the exact condition objects removed by
the current degree; leave resistance-penalty and fatigue bookkeeping separate.

- [x] **Step 2: Apply Empático backlash for unitary Cure**

Detect the modifier by its effect scope, copy recovered conditions to a new
actor-owned event stream with unique IDs, skip self-Cure, and reject the
unsupported Area/Ressurreição/Estabilizar combinations before rolling.

- [x] **Step 3: Add the catalog definition and keep ranged paths safe**

Expose `empatico` as an effect-specific Cure flaw and ensure ranged/Perception
delegation reuses the unitary behavior without a second action or duplicated
backlash.

- [x] **Step 4: Run the focused tests to verify GREEN**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure-empathetic.test.ts src/lib/powers/modifiers.test.ts src/modules/power-uses/domain/execute-power-cure-area.test.ts src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts`

Expected: PASS with unchanged behavior for non-Empático powers.

### Task 3: Verify, document and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-empathetic/progress.md`

- [x] **Step 1: Run the full verification gate**

Run `npm test`, `npm run type`, `npm run lint`, `npm run build`, targeted
Prettier checks and `git diff --check`; record exact results in the ledger.

- [x] **Step 2: Update Obsidian and SDD ledger**

Record the book rule, code evidence, backlash invariants, unsupported
combinations, exact test counts, commit hashes and clean `origin/main` state.

- [x] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): apply Empático Cure backlash"
```

- [x] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish Empático Cure ledger"
git push origin release/general
```
