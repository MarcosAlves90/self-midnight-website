# Power Nullify Area duration mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task.

**Goal:** Make the Area Nullify duration scope explicit when the selected effect is non-instant, while preserving legacy instant requests.

**Architecture:** Resolve the selected effect profile already used by the Area executor, validate a small duration-mode union before action consumption, and echo the declaration in the use result. Do not add zone state, movement, or pricing.

**Tech Stack:** TypeScript, Vitest, existing power-use domain and public barrel.

**Spec:** `docs/superpowers/specs/2026-09-05-power-nullify-area-duration-design.md`

## Global Constraints

- Use the supplied English PDF, Chapter 6, physical page 173, as the rule authority.
- Keep Area geometry, entrants/leavers, movement, persistence, UI, and Alternate Effects out of this slice.
- Preserve the result shape of instant legacy requests by omitting the optional mode.
- Reject invalid declarations before rolling or consuming the encounter action.
- Do not change `origin/main`; publish only to `origin/release/general`.

## Task 1 — Contract tests first (RED)

**Files:** `src/modules/power-uses/domain/execute-power-nullify.test.ts`

- [x] Add a non-instant Area Nullify fixture and test `chosen-area`.
- [x] Add a test for `initial-targets` and a missing-mode failure.
- [x] Add an instant-plus-mode failure and assert the roller is untouched.
- [x] Run the focused tests and capture the expected RED caused by the absent contract.

## Task 2 — Implement the smallest domain contract (GREEN)

**Files:** `src/modules/power-uses/domain/execute-power-nullify.ts`, `src/modules/power-uses/index.ts`, `src/modules/power-uses/index.test.ts`

- [x] Add `PowerNullifyAreaDurationMode` with `chosen-area` and `initial-targets`.
- [x] Add optional `durationMode` to the Area rule and use result.
- [x] Validate the mode against the resolved effect duration before action consumption.
- [x] Echo valid non-instant modes and preserve instant legacy output.
- [x] Export the type through the public barrel and test the public surface.
- [x] Run focused GREEN tests.

## Task 3 — Verification, publication, and knowledge base

- [x] Run full tests, typecheck, lint, build, Prettier, and diff check.
- [x] Review the diff for accidental state/pricing/geometry changes.
- [x] Commit and push implementation with `feat(power-uses): expose Area Nullify duration mode`.

- [x] Commit and push SDD/plan with `docs(power-uses): record Area Nullify duration design`.
- [x] Update the Obsidian note, index, coverage map, gaps, backlog, and task trail with evidence and commit hashes.
- [x] Verify a clean `release/general`, remote parity, and unchanged `origin/main`.

## Expected evidence

- RED: 5 new contract failures with 84 existing focused cases green.
- GREEN: 132 focused tests passed across the executor and public barrel.
- Regression: 178 test files / 1,449 tests passed.
- Build: 18/18 static pages generated; Edge Runtime warning remains non-blocking.
- Lint: 0 errors and 4 existing warnings; typecheck, Prettier, and diff check passed.
- Implementation publication: `0da8395` on `origin/release/general`; `origin/main` unchanged.
- Documentation publication: `45c8ba8` on `origin/release/general`.
- Publication verification: `release/general` is clean and matches its remote;
  `origin/main` remains at `3a1390c` and does not contain the release HEAD.

- Focused tests prove both valid modes, missing mode, invalid instant mode, and legacy instant compatibility.
- Full regression remains green; lint warnings are reported separately if unchanged.
- The result remains a declaration for downstream adapters, not a claim that the engine tracks a persistent zone.
