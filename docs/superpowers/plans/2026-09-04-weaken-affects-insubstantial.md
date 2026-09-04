# Weaken Affects Insubstantial Implementation Plan

For agentic workers: Follow TDD: write the failing contract tests, observe the expected failure, then implement the smallest change and re-run the focused suite.

Goal: Enforce the Affects Insubstantial rank rules across the existing Weaken entry points.

Architecture: Keep effective-rank policy in weaken-resolution.ts; pass explicit target-state evidence through each Weaken request and persist the resulting maximum in the existing ledger.

Spec: docs/superpowers/specs/2026-09-04-weaken-affects-insubstantial-design.md

## Global constraints

- Use the supplied English PDF, Chapter 6, printed p. 188.
- Preserve normal corporeal Weaken behavior and the explicit target contracts.
- Publish only to origin/release/general; leave origin/main untouched.

## Task 1: Add RED tests [x]

- Add helper tests for one-rank half effect, two-rank full effect, and invalid modifier counts.
- Extend the initial Weaken tests to prove missing afeta-intangivel fails before attack and that the effective rank controls CD and maximum.
- Cover the existing multi-trait and maintenance paths where the ledger maximum is reused.

## Task 2: Implement effective rank [x]

- Add the optional target-state field and runtime validation to Weaken requests.
- Add a shared effective-rank resolver that counts applicable afeta-intangivel applications.
- Apply the effective rank to initial/simultaneous resolution and persist it in newly created ledgers; use existing ledger maximums for maintenance.

## Task 3: Validate, publish, and document

- Run focused/full tests, npm run type, lint, Prettier, build, and git diff --check. [x]
- Commit with feat(weaken): apply affects insubstantial rank and push origin/release/general.
- Update the Obsidian research note, task ledger, index, power-gap ledger, and backlog.
