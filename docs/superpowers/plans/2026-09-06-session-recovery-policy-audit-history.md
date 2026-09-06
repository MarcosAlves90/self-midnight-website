# Session Recovery Policy Audit History Implementation Plan

> Execute esta fatia com TDD e registre o estado no ledger SDD indicado abaixo.

Goal: consultar registros da auditoria de recoveryPolicy e planejar candidatos
de retenção sem I/O.

Architecture: validar coleções e filtros, ordenar de modo estável, clonar
registros e devolver somente IDs elegíveis ao adapter.

Spec: docs/superpowers/specs/2026-09-06-session-recovery-policy-audit-history-design.md

Ledger: .superpowers/sdd/2026-09-06-session-recovery-policy-audit-history/progress.md

## Task 1: RED — query and retention contract

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-history.test.ts
- Modify: src/modules/session-state/index.ts

- Import the absent query and retention API.
- Test deterministic filters/order, limit, defensive copies, empty history,
  retention boundary/future timestamps and invalid inputs.
- Run the focused Vitest file and confirm RED.

## Task 2: GREEN — pure query and retention planner

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit-history.ts
- Modify: src/modules/session-state/index.ts

- Add query and retention policy types.
- Implement querySessionRecoveryPolicyAuditRecords.
- Implement planSessionRecoveryPolicyAuditRetention.
- Keep deletion and storage in the adapter.
- Run focused tests and session-state regression.

## Task 3: documentation and verification

- Update the Obsidian vault research note, coverage map, gaps, backlog,
  task ledger, index and diary.
- Run typecheck, lint, targeted Prettier, full tests, build and diff check.
- Commit: feat: add session recovery policy audit history
- Push to origin/release/general; never modify origin/main.
