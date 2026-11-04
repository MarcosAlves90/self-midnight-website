# Treatment Disease/Poison Bonus Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Model the Treatment bonus against disease and poison saves.

**Architecture:** Add a session transition beside Moribund Treatment that
resolves the trained `TRATAMENTO` skill, stores a descriptor-scoped one-use
modifier, and reuses the existing saving-throw consumption boundary.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-treatment-disease-poison-design.md`

## Constraints

- Require an explicit CD; do not invent a universal disease/poison difficulty.
- Use +2 for one degree and +5 for three or more degrees.
- Apply the self-treatment –5 once and only in this operation.
- Preserve the existing non-session skill APIs and temporary-modifier model.

### Task 1: Define the regression contract

**Files:**

- Create: `src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts`
- Modify: `src/modules/combat-consequences/index.test.ts`

- [x] Cover +2, +5, failure, self-treatment, descriptor filtering and input
      immutability.
- [x] Verify the public barrel exposes the new operation and types.

### Task 2: Implement the session transition

**Files:**

- Create: `src/modules/combat-consequences/domain/execute-treatment-disease-poison.ts`
- Modify: `src/modules/combat-consequences/index.ts`

- [x] Validate the request and resolve `TRATAMENTO` against the explicit CD.
- [x] Apply the result as a one-use descriptor-scoped modifier.
- [x] Return the immutable session and event sequence.

### Task 3: Verify and publish

**Files:**

- Create: `.superpowers/sdd/2026-09-03-treatment-disease-poison/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

- [x] Run focused and full verification gates.
- [x] Record evidence and commit functional code.
- [ ] Publish the ledger and push `release/general`.
