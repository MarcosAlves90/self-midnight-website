# Session Recovery Policy Audit Storage Decision Implementation Plan

> Execute esta fatia com TDD e registre o estado no ledger SDD indicado abaixo.

Goal: classificar escrita de registro como append, duplicate ou conflict.

Architecture: validar registros, exigir identidade lógica igual e comparar uma
impressão estável; deixar resolução e persistência no adapter.

Spec: docs/superpowers/specs/2026-09-06-session-recovery-policy-audit-storage-decision-design.md

Ledger: .superpowers/sdd/2026-09-06-session-recovery-policy-audit-storage-decision/progress.md

## Task 1: RED — write decision contract

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-storage-decision.test.ts
- Modify: src/modules/session-state/index.ts

- Test append, equivalent retry, conflicting retry and mismatched IDs.
- Run the focused Vitest file and confirm RED.

## Task 2: GREEN — pure classifier

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-storage-decision.ts
- Modify: src/modules/session-state/index.ts

- Add the write-decision union and classifier.
- Validate records through the existing history boundary.
- Compare metadata and snapshots explicitly.
- Run focused tests and session-state regression.

## Task 3: documentation and verification

- Update the Obsidian vault research note, coverage map, gaps, backlog,
  task ledger, index and diary.
- Run typecheck, lint, targeted Prettier, full tests, build and diff check.
- Commit: feat: add session recovery policy audit storage decision
- Push to origin/release/general; never modify origin/main.
