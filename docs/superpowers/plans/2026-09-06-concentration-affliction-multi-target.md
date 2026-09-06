# Concentration Affliction em Multiattack e Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Emit explicit Concentration Affliction tokens from Multiattack and Split without changing the single-action attack contract.

**Architecture:** Extract the existing single-target eligibility decision into a small helper backed by the serializable `PowerConcentrationAffliction` factory. Each multi-target wrapper calls it after its per-target Affliction application; Split passes the reduced rank. Maintenance remains the existing unitary executor, so there is no global scheduler or multi-token action shortcut.

**Spec:** `docs/superpowers/specs/2026-09-06-concentration-affliction-multi-target-design.md`

## Task 1: Write RED composition tests

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts`

- [x] Add a specific `concentracao-aflicao` fixture and assert one token per
      failed hit in Multiattack.
- [x] Assert Split tokens preserve each target's reduced rank.
- [x] Assert miss, resistance, third degree and generic `concentracao` keep
      their current no-token/rejection behavior.
- [x] Run the two focused files and observe RED before production changes.

## Task 2: Extract shared eligibility and integrate Multiattack

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`

- [x] Move the single-target eligibility decision to a reusable helper that
      accepts an explicit effective rank and application/session state.
- [x] Keep the generic `concentracao` rejection and allow only the specific
      `concentracao-aflicao` modifier.
- [x] Add optional per-target and aggregate token fields to Multiattack.
- [x] Run focused tests and preserve the one-action attack behavior.

## Task 3: Integrate Split with reduced rank

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-affliction.test.ts`

- [x] Add the same token fields and collection to Split.
- [x] Pass `attack.rank` to the shared helper and verify each token's CD rank
      remains reduced during later unitary maintenance.
- [x] Keep Progressive/Secondary output and generic rejection unchanged.
- [x] Run all focused composition tests.

## Task 4: Verify, document, commit, and publish

**Files:**

- Modify: the spec/plan checklists
- Update: Obsidian research, task, backlog, map, index, gaps and journal notes

- [x] Run full tests, typecheck, lint, Prettier, build and staged diff check.
- [x] Record PDF evidence, composition inference, action-economy limit,
      changed files, test counts and commit in Obsidian.
- [x] Commit `523fecb` and push to `origin/release/general`; keep
      `origin/main` intact.
- [x] Re-read the backlog and select the next independent slice: investigate
      the next explicit producer or the storage/reconciliation contract.
