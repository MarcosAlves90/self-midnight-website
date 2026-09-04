# Damage Secondary Effect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an explicit no-action secondary Damage resistance for the `Secondary Effect` extra.

**Architecture:** Reuse the existing Damage resistance consequence pipeline through a shared internal resolver. The primary attack emits an immutable secondary request on hit, while `advanceEncounterTurn` consumes caller-provided requests for the attacker whose turn ended.

**Tech Stack:** TypeScript, Vitest, Next.js, existing encounter/session domains.

**Spec:** `docs/superpowers/specs/2026-09-04-damage-secondary-effect-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, printed p. 196.
- Preserve primary Damage behavior and no-target-character compatibility.
- The secondary path performs no attack check and consumes no action.
- Publish only to `origin/release/general`; leave `origin/main` untouched.

---

### Task 1: Add RED contracts [x]

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.test.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Write tests for emission, no-action secondary resolution, and turn routing.**
- [x] **Step 2: Run the focused tests and confirm failure because the secondary executor and schedule contract are absent.**

### Task 2: Implement the smallest shared secondary path [x]

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`
- Create: `src/modules/power-uses/domain/execute-secondary-power-attack-damage-resistance.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] **Step 1: Extract only the duplicated Damage resistance application into an internal helper.**
- [x] **Step 2: Add the `SecondaryDamageResistanceRequest` and result contract.**
- [x] **Step 3: Emit the request only after a primary hit and use normal secondary resistance settings.**
- [x] **Step 4: Implement the no-action secondary executor using the shared resolver.**
- [x] **Step 5: Run focused tests and confirm GREEN.**

### Task 3: Integrate explicit turn scheduling [x]

**Files:**

- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

- [x] **Step 1: Validate `secondaryDamageResistances` as an actor-keyed request schedule.**
- [x] **Step 2: Execute only requests for the participant whose turn ended and return their results.**
- [x] **Step 3: Run the complete focused regression.**

### Task 4: Verify, document, and publish [ ]

**Files:**

- Modify: Obsidian task/index/gap/backlog ledgers.
- Create: Obsidian research note for Secondary Effect.
- Modify: `docs/superpowers/plans/2026-09-04-damage-secondary-effect.md`

- [x] **Step 1: Run full tests, typecheck, lint, Prettier, diff check, and build.**
- [ ] **Step 2: Commit with `feat(damage): support secondary effect` and push `origin/release/general`.**
- [ ] **Step 3: Record the commit and validation evidence in Obsidian.**
