# Cure Resurrection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Support the `ressurreicao` Cure extra with an explicit time-since-death window and CD 20 check.

**Architecture:** Extend the existing Cure executor with a dedicated resurrection branch after effect/participant validation. Reuse the existing Cure roll/action contracts and apply the state transition through `applySessionEvent`; expose retry metadata without inventing history or extra-effort state.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-resurrection-design.md`

## Global Constraints

- Preserve normal Cure and Energizante behavior.
- Require explicit time since death; never infer it from condition payloads.
- Do not consume extra effort without an existing authorized extra-effort request.
- Do not mutate inputs or silently revive a target outside the rank window.

### Task 1: Define Resurrection through failing tests

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write failing tests**

Cover dead target without the extra, missing/expired time window, successful CD 20 restoration to Incapacitado, failed attempt with retry metadata and unchanged session, action consumption, and public barrel behavior.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL because Ressurreição, explicit death age, and result metadata do not exist.

### Task 2: Implement the resurrection branch

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Validate the selected extra and window**

Identify `ressurreicao` by modifier id/application, require a dead target and explicit finite non-negative minutes, and reject ages at or above the effective rank before rolling.

- [x] **Step 2: Resolve CD 20 and thread the action/state**

Use the Cure rank plus request modifiers, consume the declared action, return retry metadata on failure, and on success replace Morto with Incapacitado while preserving identity/origin/components.

- [x] **Step 3: Preserve normal Cure paths**

Return `resurrection: null` for non-resurrection calls and keep existing damage/Energizante ordering and counters stable.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the focused command from Task 1 and confirm all tests pass.

### Task 3: Verify, document, and publish

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-resurrection/progress.md`

- [x] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, Prettier check for changed files, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record source semantics, strict time window, CD 20, state replacement, retry metadata, test counts, commit hashes, and remaining retry/history/UI gaps.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/power-uses docs/superpowers/specs/2026-09-03-cure-resurrection-design.md docs/superpowers/plans/2026-09-03-cure-resurrection.md
git commit -m "feat(power-uses): support cure resurrection"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-cure-resurrection/progress.md
git add docs/superpowers/plans/2026-09-03-cure-resurrection.md docs/superpowers/specs/2026-09-03-cure-resurrection-design.md
git commit -m "docs: publish cure resurrection ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.

## Completion evidence

- Full gate passed on 2026-09-03: `npm test` (108 files/708 tests), `npm run type`, `npm run lint` (0 errors/4 pre-existing warnings), Prettier check, `npm run build`, and `git diff --check`.
- Obsidian coverage, gap, backlog, and diary notes were updated with the strict death-age window, CD 20 transition, and retry boundary.
- SDD ledger: `.superpowers/sdd/2026-09-03-cure-resurrection/progress.md`.
- Functional commit: `491fb6b`.
- Documentation commit: `392783b`; ledger commit: `af128b4`; `origin/release/general` was verified at `af128b4` and `origin/main` remained unchanged.
