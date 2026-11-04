# Session Recovery Policy Audit Implementation Plan

> Execute esta fatia com TDD e registre o estado no ledger SDD indicado abaixo.

Goal: expor uma projeção/diff puro e determinístico do recoveryPolicy efetivo
das entradas de Weaken, sem acoplar o domínio a persistência.

Architecture: projetar somente identidade e política do ledger de sessão;
normalizar legado para automatic; comparar snapshots por identidade composta;
manter metadados de journal fora da projeção.

Spec: docs/superpowers/specs/2026-09-06-session-recovery-policy-audit-design.md

Ledger: .superpowers/sdd/2026-09-06-session-recovery-policy-audit/progress.md

## Task 1: RED — projection and diff contract

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit.test.ts
- Modify: src/modules/session-state/index.ts

- Import the absent projection and diff API.
- Add tests for deterministic sorting, legacy normalization, immutability,
  field-specific equality, and created/updated/removed changes.
- Run:
  npx vitest run src/modules/session-state/domain/session-recovery-policy-audit.test.ts
- Confirm RED because the module/API are absent.

## Task 2: GREEN — pure projection and diff

Files:

- Create: src/modules/session-state/domain/session-recovery-policy-audit.ts
- Modify: src/modules/session-state/index.ts

- Add SessionRecoveryPolicyAuditEntry and change types.
- Implement projectSessionRecoveryPolicyAudit.
- Implement diffSessionRecoveryPolicyAudit.
- Normalize missing policy to automatic; do not inspect participant kind.
- Keep all functions pure and return fresh snapshots.
- Run focused tests and npx vitest run src/modules/session-state.

## Task 3: documentation and verification

- Update the Obsidian vault notes:
  \_Pesquisa - Session Recovery Policy Audit.md,
  02 Mapa De Cobertura Atual.md,
  04 Gaps - Combate, Condições e Recursos De Sessão.md,
  05 Gaps - Poderes, Limites e Resolução.md,
  10 Backlog Priorizado - Plataforma M&M.md,
  \_Tarefas - Desenvolvimento M&M.md,
  00 Índice - Gaps M&M.md, and the current diary.
- Run typecheck, lint, targeted Prettier, full tests, build and diff check.
- Commit: feat: add session recovery policy audit
- Push to origin/release/general; never modify origin/main.
