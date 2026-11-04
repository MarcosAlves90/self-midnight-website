# Session Recovery Policy Audit Record Implementation Plan

> Execute esta fatia com TDD e registre o estado no ledger SDD indicado abaixo.

Goal: criar envelope append-only puro para mudanças de recoveryPolicy, com
metadados fornecidos pelo adapter.

Architecture: validar metadata e mudanças, ordenar por identidade, clonar
snapshots e criar IDs lógicos determinísticos; não persistir nem mutar estado.

Spec: docs/superpowers/specs/2026-09-06-session-recovery-policy-audit-record-design.md

Ledger: .superpowers/sdd/2026-09-06-session-recovery-policy-audit-record/progress.md

## Task 1: RED — record contract

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-record.test.ts
- Modify: src/modules/session-state/index.ts

- Import the absent record factory and types.
- Test metadata validation, shape validation, ordering, deterministic IDs,
  empty batches, duplicate identities and snapshot immutability.
- Run the focused Vitest file and confirm RED.

## Task 2: GREEN — pure append-only record factory

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-record.ts
- Modify: src/modules/session-state/index.ts

- Add metadata and record types.
- Implement createSessionRecoveryPolicyAuditRecords.
- Clone all snapshots and sort without mutating input.
- Export the public factory and types.
- Run focused tests and session-state regression.

## Task 3: documentation and verification

- Update the Obsidian vault research note, coverage map, gaps, backlog,
  task ledger, index and diary.
- Run typecheck, lint, targeted Prettier, full tests, build and diff check.
- Commit: feat: add session recovery policy audit records
- Push to origin/release/general; never modify origin/main.
