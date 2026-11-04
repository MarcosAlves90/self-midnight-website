# Affliction Sleep runtime — Implementation Plan

> **For agentic workers:** use the superpowers TDD loop: write the contract
> tests first, observe RED, implement the smallest GREEN change, then verify
> the full repository before publication.

**Goal:** project and explicitly clear the runtime behavior of the `Asleep`
condition selected by Affliction `Sleep`.

**Architecture:** reuse the existing action-restriction and active-defense
projection points, add one read-only awareness projection, and add an
event-backed wake helper. Do not create duplicated derived conditions.

**Spec:** `docs/superpowers/specs/2026-09-05-affliction-sleep-runtime-design.md`

## Task 1 — Contract tests first (RED)

- [x] Extend `session-action-restriction.test.ts` for `adormecido` and the
      compatibility id `asleep`.
- [x] Add `session-awareness.test.ts` for unaware/aware projection.
- [x] Extend `project-character-defenses.test.ts` to derive Defenseless.
- [x] Add `sleep-condition.test.ts` for all wake reasons, invalid evidence,
      idempotence, independent-condition preservation, and immutability.
- [x] Add public-barrel compile/runtime assertions.
- [x] Run focused tests and capture the expected missing-contract failures.

## Task 2 — Minimal GREEN implementation

- [x] Add sleep identifiers to the existing action and defense projections.
- [x] Add `getSessionAwareness` and the `SessionAwareness` type.
- [x] Add `wakeSessionParticipant` with explicit `SessionWakeReason` validation.
- [x] Export the new function and types through `session-state`.
- [x] Run focused tests and preserve all legacy paths.

## Task 3 — Verification, knowledge base, and publication

- [x] Run full tests, typecheck, lint, Prettier, diff check, and build.
- [x] Update the Obsidian research note, index, coverage map, powers gaps,
      backlog, and task diary with source/page, limits, evidence, and hashes.
- [x] Commit implementation and documentation with Conventional Commits.
- [x] Push only `origin/release/general`; verify `origin/main` is unchanged.

## Definition of Done

- No untracked or unstaged changes remain after publication.
- The release branch matches its remote and the primary branch remains clean.
- The final report states exact validation output and any pre-existing warnings.

## Evidence

- RED: 4 assertion failures plus 2 missing-module failures in the new
  contracts; existing focused tests stayed green.
- GREEN: 6 focused files / 42 tests passed; the additional defense-target
  integration is covered by the full regression.
- Regression: 180 test files / 1,468 tests passed.
- `npm run type`, `npm run lint`, `npm run build`, Prettier, and `git diff
--check` passed. The build generated 18/18 pages; Node emitted only its
  existing `module.register()` deprecation notice.
- Implementation commit: `a3a3716`, pushed to `origin/release/general`.
