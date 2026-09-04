# Damage Penetrating and Impervious Implementation Plan

For agentic workers: Follow TDD: write the failing contract tests, observe the expected failure, then implement the smallest change and re-run the focused suite.

Goal: Add explicit Impervious projection and Penetrating resolution to the existing Damage power executor.

Architecture: Project Impervious beside Toughness in character-defense, then keep the Damage/Impervious threshold decision in the power-use domain.

Spec: docs/superpowers/specs/2026-09-04-damage-penetrating-impervious-design.md

## Global constraints

- Use the supplied English PDF, Chapter 6, printed pp. 193 and 195.
- Preserve legacy Damage behavior when no target character is provided.
- Publish only to origin/release/general; leave origin/main untouched.

## Task 1: Add RED tests [x]

- Add Toughness projection coverage for Impervious rank.
- Add Damage tests for ignored damage, Penetrating partial rank, full-rank damage above the threshold, and invalid Penetrating rank.

## Task 2: Implement the rule [x]

- Expose impervious on CharacterToughnessProjection and derive it from permanent Protection modifiers.
- Add a shared Penetrating rank resolver and validate it before the attack.
- Resolve the Impervious threshold after a hit, before temporary save consumption, and use the resulting rank for the resistance CD.

## Task 3: Validate, publish, and document [ ]

- Run focused/full tests, npm run type, lint, Prettier, build, and git diff --check. [x]
- Commit with feat(damage): resolve penetrating impervious and push origin/release/general. [ ]
- Update the Obsidian research note, task ledger, index, power-gap ledger, and backlog. [x]
