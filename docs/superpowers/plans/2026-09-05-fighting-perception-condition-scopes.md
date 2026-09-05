# Fighting and Perception Condition Scopes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Represent and project the M&M `Fighting` and `Perception` variants of `Disabled` and `Impaired` without scope inference.

**Architecture:** Add one shared `CheckTrait` contract in check resolution, keep condition IDs/predicates centralized in session state, and thread the optional declaration through skill and power-attack adapters. The condition projector remains pure and applies precedence only among conditions that match the requested check kind and trait.

**Tech Stack:** TypeScript, Vitest, existing session/skill/combat domain modules, Markdown SDD and Obsidian ledger.

**Spec:** `docs/superpowers/specs/2026-09-05-fighting-perception-condition-scopes-design.md`

## Global Constraints

- Use the supplied English M&M PDF, Chapter 1, page 17, as the rule authority.
- Do not infer scope from labels, translations, `components`, skill names, or power range.
- Preserve optional-field compatibility and immutable session state.
- Follow RED → GREEN → REFACTOR and run fresh verification before completion.

---

### Task 1: Shared trait and condition projection contract

**Files:**

- Modify: `src/modules/check-resolution/domain/types.ts`
- Modify: `src/modules/check-resolution/index.ts`
- Modify: `src/modules/session-state/domain/condition-implications.ts`
- Modify: `src/modules/session-state/domain/session-condition-modifiers.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/domain/session-attack-modifiers.ts`
- Modify: `src/modules/session-state/index.ts`
- Test: `src/modules/session-state/domain/condition-implications.test.ts`
- Test: `src/modules/session-state/domain/session-condition-modifiers.test.ts`

**Interfaces:**

- Produces `CheckTrait`, four scoped condition catalogs/predicates, and
  `collectSessionConditionModifiers(conditions, kind, checkTrait?)`.
- Extends `collectTemporaryModifiers` and the attack modifier request without
  changing existing positional arguments.

- [x] Write failing catalog, predicate, cross-scope, and precedence tests.
- [x] Run focused session tests and confirm failure from missing contracts.
- [x] Implement the shared trait and scoped projector.
- [x] Run focused tests and confirm GREEN.
- [x] Refactor only after GREEN; preserve existing IDs and ordering.

### Task 2: Skill resolution session integration

**Files:**

- Modify: `src/modules/skill-resolution/domain/types.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-opposed-character-skill.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-character-teamwork.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-skill.ts`
- Modify: `src/modules/check-resolution/domain/types.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-skill.test.ts`
- Test: `src/modules/skill-resolution/domain/resolve-opposed-character-skill.test.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-teamwork.test.ts`

**Interfaces:**

- Character skill requests and participant requests accept optional
  `checkTrait?: CheckTrait`.
- Session-backed skill projection includes condition penalties and preserves
  the declaration in the resulting check request.

- [x] Write failing direct, Perception, opposed, and teamwork session tests.
- [x] Run focused skill tests and confirm failure.
- [x] Implement minimal condition composition and forwarding.
- [x] Run focused tests and confirm GREEN.
- [x] Refactor duplicate participant forwarding only after GREEN.

### Task 3: Power attack Fighting integration

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split.ts`
- Modify: `src/modules/combat-resolution/domain/types.ts`
- Modify: `src/modules/combat-resolution/domain/resolve-combat.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-attack-split.test.ts`

- [x] Write failing explicit Fighting forwarding and compound-target tests.
- [x] Run focused power tests and confirm failure.
- [x] Implement forwarding through first-class attack requests and wrappers.
- [x] Run focused tests and confirm GREEN.

### Task 4: Verification and knowledge ledger

**Files:**

- Create: Obsidian `_Pesquisa - Fighting Perception Condition Scopes.md`
- Modify: Obsidian README, index, coverage map, combat gaps, prioritized backlog, and task ledger.

- [x] Run focused tests, full `npm test`, typecheck, lint, Prettier, build, and `git diff --check`.
- [x] Update Obsidian with source page, evidence, implementation boundary, residuals, and links.
- [x] Commit implementation with a Conventional Commit (`916b8d2`).
- [x] Push `release/general` only; confirm `origin/main` is unchanged.
- [ ] Commit and push the final SDD plan state.
