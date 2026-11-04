# Empathetic Area Cure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Support Empático in the existing multi-target Cure operation.

**Architecture:** Reuse `recoverCureTarget` and `applyEmpathicBacklash`; collect
only recovered damage conditions from non-self targets and apply the backlash
after all target transitions.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, Next.js build.

**Spec:** `docs/superpowers/specs/2026-09-03-cure-empathetic-area-design.md`

## Global Constraints

- Do not mutate input session, encounter, power or request objects.
- Preserve one shared roll, one action and the existing per-target degree.
- Do not transfer self-recovered conditions or Energizante fatigue twice.
- Keep Area + Ressurreição/Estabilizar explicitly unsupported.

---

### Task 1: Define the regression contract

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure-area.test.ts`

- [x] **Step 1: Add regression tests**

Cover transfer from multiple other targets, no transfer from a self-target,
fresh actor-owned IDs and preservation of non-recoverable conditions.

- [x] **Step 2: Run the focused regression**

The area and unitary Empático suites pass after the transition is enabled.

### Task 2: Implement the shared area transition

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`

- [x] **Step 1: Remove the stale Area rejection**

Keep validation for unsupported Ressurreição and Estabilizar combinations.

- [x] **Step 2: Apply accumulated Empático backlash**

Collect recovered damage conditions by non-self target and apply them once the
target loop has completed.

- [x] **Step 3: Run focused tests**

Existing Area, unitary Empático and modifier regressions remain green.

### Task 3: Verify, document and publish

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Create: `.superpowers/sdd/2026-09-03-cure-empathetic-area/progress.md`

- [ ] **Step 1: Run the full verification gate**

Run the full Vitest, typecheck, lint, build, targeted formatting checks and
`git diff --check` gates.

- [ ] **Step 2: Update Obsidian and SDD ledger**

Record the book rule, code evidence, invariants, test counts, commit hashes and
the clean `origin/main` state.

- [ ] **Step 3: Commit functional changes**

```bash
git commit -m "feat(power-uses): support empathetic area Cure"
```

- [ ] **Step 4: Commit documentation and push**

```bash
git commit -m "docs: publish empathetic area Cure ledger"
git push origin release/general
```
