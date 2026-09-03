# Moribund Round Scheduling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Run explicitly scheduled Moribund Fortitude checks only when an encounter turn advances into a new round.

**Architecture:** Extend the existing pure `encounter-session-state` transition with optional scheduling data. The transition owns timing and ordering, while `executeMoribundFortitudeCheck` remains the only condition rule; caller-provided modifiers and a participant-aware d20 roller keep randomness and authorization at the boundary.

**Tech Stack:** TypeScript, Vitest, existing `encounter-session-state`, `combat-consequences`, `encounter-state`, `session-state`, and check-resolution modules.

**Spec:** `docs/superpowers/specs/2026-09-03-moribund-round-scheduling-design.md`

## Global Constraints

- Preserve the two-argument `advanceEncounterTurn(encounter, session)` contract.
- Execute checks only when the returned encounter advances its round.
- Use initiative order for deterministic participant ordering.
- Do not invent modifiers, persist history, or mutate input aggregates.

---

### Task 1: Define scheduling behavior through failing tests

**Files:**
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- Modify: `src/modules/encounter-session-state/index.test.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`

**Interfaces:**
- Consumes: existing turn transition and `executeMoribundFortitudeCheck` contracts.
- Produces: `AdvanceEncounterTurnOptions`, `AdvanceEncounterTurnResult.moribundFortitude`, and the optional third function argument.

- [x] **Step 1: Write failing tests**

Add tests for: legacy result has empty checks; no check occurs before round wrap; a wrapped round executes declared checks in initiative order and returns their statuses; invalid scheduled participant and invalid roller fail before advancing; and a public barrel test that checks the new field/function contract.

Use session events to create Moribundo and `vi.fn((participantId) => participantId === "alice" ? 15 : 14)` to make ordering observable.

- [x] **Step 2: Run focused tests to verify RED**

Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts src/modules/encounter-session-state/index.test.ts`

Expected: FAIL because the optional scheduling contract and returned field do not exist.

### Task 2: Implement explicit round scheduling

**Files:**
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/index.ts`

**Interfaces:**
- Consumes: `AdvanceEncounterTurnOptions`, `MoribundFortitudeCheckRequest`, and `executeMoribundFortitudeCheck`.
- Produces: deterministic `moribundFortitude` results and the same encounter/session fields as before.

- [x] **Step 1: Validate options before advancing**

Require an object when options is provided, require `moribundFortitude` to be a non-null object when present, require every id to be non-empty and present in the encounter and session, require each modifier value list to be an array, and reject a non-function `rollMoribundFortitude` before calling `applyEncounterEvent`.

- [x] **Step 2: Add the optional result field and preserve legacy timing**

Initialize `moribundFortitude` as an empty list. Keep all current fatigue and duration work unchanged. After `roundAdvanced` duration processing, if a schedule exists, iterate `nextEncounter.initiativeOrder.filter(id => own schedule[id])` and invoke the existing executor with the participant's modifiers and `rollMoribundFortitude === undefined ? undefined : () => rollMoribundFortitude(participantId)`.

- [x] **Step 3: Export the option type**

Export `AdvanceEncounterTurnOptions` from the module barrel without changing existing exports.

- [x] **Step 4: Run focused tests to verify GREEN**

Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts src/modules/encounter-session-state/index.test.ts`

Expected: all focused tests pass.

### Task 3: Verify, document, and publish the slice

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-moribund-round-scheduling/progress.md`

- [x] **Step 1: Run the full verification gate**

Run sequentially: `npm test`, `npm run type`, `npm run lint`, `npx prettier --check src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`, `npm run build`, and `git diff --check`.

- [x] **Step 2: Update Obsidian**

Record the book timing, explicit schedule contract, deterministic ordering, no-op legacy path, test counts, commit hashes, and remaining immediate-check/authorization/history/UI gaps. Update coverage from “agendamento por rodada” to “agendamento explícito por rodada”.

- [x] **Step 3: Complete SDD artifacts**

Mark the plan complete and record exact verification outcomes, including pre-existing lint warnings.

- [x] **Step 4: Commit functional changes**

```bash
git add src/modules/encounter-session-state docs/superpowers/specs/2026-09-03-moribund-round-scheduling-design.md docs/superpowers/plans/2026-09-03-moribund-round-scheduling.md
git commit -m "feat(encounter): schedule moribund round checks"
```

- [x] **Step 5: Commit documentation and push**

```bash
git add -f .superpowers/sdd/2026-09-03-moribund-round-scheduling/progress.md
git add docs/superpowers/plans/2026-09-03-moribund-round-scheduling.md docs/superpowers/specs/2026-09-03-moribund-round-scheduling-design.md
git commit -m "docs: finalize moribund round ledger"
git push origin release/general
```

Verify `origin/release/general` points to the pushed commit and `origin/main` remains unchanged.

## Completion evidence

- Full gate passed on 2026-09-03: `npm test` (108 files/693 tests), `npm run type`, `npm run lint` (0 errors/4 pre-existing warnings), Prettier check, `npm run build`, and `git diff --check`.
- Obsidian coverage, gap, backlog, and diary notes were updated with the explicit schedule contract and remaining boundaries.
- SDD ledger: `.superpowers/sdd/2026-09-03-moribund-round-scheduling/progress.md`.
- Functional commit: `201c863`.
- Documentation commit and remote verification are recorded after publication.
