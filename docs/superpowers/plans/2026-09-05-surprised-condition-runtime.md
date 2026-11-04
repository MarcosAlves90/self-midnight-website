# Runtime de Surprised — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projetar `Surprised` como `Stunned + Vulnerable` nas projeções de
ação e defesa ativa, usando apenas condições explicitamente persistidas.

**Architecture:** O catálogo de aliases fica em
`src/modules/session-state/domain/condition-implications.ts`. A restrição de
ação reutiliza o predicado no ramo forte existente. A projeção de defesa ativa
reutiliza `getActiveDefenseCondition` e o caminho atual de `Vulnerable`.

**Source:** PDF primário em inglês, Cap. 1, pp. 17–19.

**Spec:** `docs/superpowers/specs/2026-09-05-surprised-condition-runtime-design.md`

## Global Constraints

- Preservar `release/general`; não alterar `origin/main`.
- Não criar eventos, persistência derivada, remoção automática ou descoberta
  automática de surpresa.
- Não inventar regras de iniciativa, Perception, cobertura, geometria,
  distância ou replay.
- Reutilizar as projeções existentes e manter aliases explícitos.
- `Defenseless` deve continuar vencendo `Vulnerable` e `Stunned` vencendo
  `Dazed`.

---

### Task 1: Add the Surprised catalog and public predicate

**Files:**

- Modify: `src/modules/session-state/domain/condition-implications.ts`
- Modify: `src/modules/session-state/domain/condition-implications.test.ts`
- Modify: `src/modules/session-state/index.ts`
- Modify: `src/modules/session-state/index.test.ts`

**Interfaces:**

- Add `SURPRISED_CONDITION_IDS` with `surpreso` and `surprised`.
- Add `isSurprisedCondition(conditionId: unknown): boolean`.
- Export both through the session-state barrel.

- [x] **Step 1: Write the failing test**

Add parameterized tests for both aliases and ensure unrelated IDs remain
false. Add a barrel assertion for the new predicate and catalog.

- [x] **Step 2: Run focused tests to verify RED**

```bash
npm test -- --run src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/index.test.ts
```

Expected: the new symbols are absent and the new assertions fail.

- [x] **Step 3: Write the minimal implementation**

Add the readonly tuple and type-safe predicate beside the existing condition
catalogs; export it from the barrel without changing stored data.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the same focused command and confirm all assertions pass.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state/domain/condition-implications.ts src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/index.ts src/modules/session-state/index.test.ts
git commit -m "feat(session-state): catalog surprised condition"
```

### Task 2: Project Surprised consequences

**Files:**

- Modify: `src/modules/session-state/domain/session-action-restriction.ts`
- Modify: `src/modules/session-state/domain/session-action-restriction.test.ts`
- Modify: `src/modules/character-defense/domain/project-character-defenses.ts`
- Modify: `src/modules/character-defense/domain/project-character-defenses.test.ts`
- Modify: `src/modules/character-defense/domain/project-character-toughness.test.ts`

**Interfaces:**

- `getSessionActionRestriction` returns `stunned` for both Surprised aliases.
- `getActiveDefenseCondition` treats both aliases as `vulneravel`, so the
  existing defense projection halves active defenses and preserves
  `indefeso` precedence.

- [x] **Step 1: Write the failing tests**

Add action tests for both aliases, a stronger Stunned precedence case, defense
tests for rounded-up active defenses and `indefeso` precedence, and a
participant-isolation case where another participant is surprised.

- [x] **Step 2: Run focused tests to verify RED**

```bash
npm test -- --run src/modules/session-state/domain/session-action-restriction.test.ts src/modules/character-defense/domain/project-character-defenses.test.ts src/modules/character-defense/domain/project-character-toughness.test.ts
```

Expected: Surprised currently behaves as unrestricted/normal defense.

- [x] **Step 3: Write the minimal implementation**

Import `isSurprisedCondition` into the action and defense projections. Add it
only to the existing strong-action and vulnerable-defense branches.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the focused command again. Confirm existing sleep, incapacitated,
defenseless and vulnerable cases remain green.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state/domain/session-action-restriction.ts src/modules/session-state/domain/session-action-restriction.test.ts src/modules/character-defense/domain/project-character-defenses.ts src/modules/character-defense/domain/project-character-defenses.test.ts src/modules/character-defense/domain/project-character-toughness.test.ts
git commit -m "fix(combat): project surprised condition consequences"
```

### Task 3: Full verification, review, Obsidian handoff and publication

**Files:**

- Verify: `docs/superpowers/specs/2026-09-05-surprised-condition-runtime-design.md`
- Verify: `docs/superpowers/plans/2026-09-05-surprised-condition-runtime.md`
- Update outside repository: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Surprised Condition Runtime.md`
- Update outside repository: `README.md`, `00 Índice - Gaps M&M.md`, `02 Mapa De Cobertura Atual.md`, `04 Gaps - Condições e Recursos De Sessão.md`, `10 Backlog Priorizado - Plataforma M&M.md`, `_Tarefas - Desenvolvimento M&M.md`, `Diário - 2026-09-02 - Investigação M&M.md`

- [x] **Step 1: Run every verification gate freshly**

```bash
npm test -- --run
npm run type
npm run lint
npm run build
npx prettier --check src/modules/session-state/domain/condition-implications.ts src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/domain/session-action-restriction.ts src/modules/session-state/domain/session-action-restriction.test.ts src/modules/session-state/index.ts src/modules/session-state/index.test.ts src/modules/character-defense/domain/project-character-defenses.ts src/modules/character-defense/domain/project-character-defenses.test.ts src/modules/character-defense/domain/project-character-toughness.test.ts docs/superpowers/specs/2026-09-05-surprised-condition-runtime-design.md docs/superpowers/plans/2026-09-05-surprised-condition-runtime.md
git diff --check
```

Expected: zero errors and all changed-file formatting passes. Record any
non-blocking tooling warnings honestly.

- [x] **Step 2: Review and update Obsidian**

Record PDF pages, code evidence, RED/GREEN counts, exact limits, reviewer
result, commit hashes and the remote branch state. Link the new note from all
listed vault indexes and keep the next slice evidence-based.

- [x] **Step 3: Commit final documents and publish**

Commit the final in-repository plan/spec state, push `release/general`, verify
that `origin/release/general` matches HEAD and that `origin/main` is unchanged.
