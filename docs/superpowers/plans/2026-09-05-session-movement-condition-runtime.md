# Runtime de Movimento das Condições Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expor uma projeção pura de `normal`, `hindered` ou `immobile` para as condições do estado de sessão e derivar a parte `Dazed` de `Abatido`.

**Architecture:** O catálogo de IDs permanece centralizado em `condition-implications.ts`. Uma consulta nova lê as condições do participante e aplica a precedência `immobile > hindered > normal`; a guarda de ações existente apenas passa a reconhecer `abatido` como `dazed`. Nenhum evento, estado persistido, cálculo de mapa ou bloqueio genérico de ação `move` será adicionado.

**Tech Stack:** TypeScript, Vitest, npm scripts, Prettier, ESLint, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-05-session-movement-condition-runtime-design.md`

## Global Constraints

- Use o PDF primário em inglês, Cap. 1, pp. 17–19, como autoridade para Hindered, Immobile, Fatigued, Exhausted, Prone, Staggered e Paralyzed.
- Preserve aliases e payloads existentes; não migre condições persistidas.
- A consulta deve ser pura e não deve introduzir estado derivado persistido.
- Não inferir `Restrained` sem âncora/autoridade explícita.
- Não bloquear toda ação `move`; `Immobile` ainda permite ações não locomotoras segundo o livro.
- Manter a branch `release/general`; não alterar `origin/main`.

---

### Task 1: Add failing condition catalogs and movement contract

**Files:**

- Modify: `src/modules/session-state/domain/condition-implications.ts`
- Create: `src/modules/session-state/domain/session-movement-restriction.ts`
- Create: `src/modules/session-state/domain/session-movement-restriction.test.ts`
- Modify: `src/modules/session-state/index.ts`
- Modify: `src/modules/session-state/index.test.ts`

**Interfaces:**

- Produces `HINDERED_CONDITION_IDS`, `IMMOBILE_CONDITION_IDS`, `isHinderedCondition`, `isImmobileCondition`, `SessionMovementRestriction` and `getSessionMovementRestriction`.
- The query signature is `getSessionMovementRestriction(session: SessionState, participantId: string): SessionMovementRestriction`.

- [x] **Step 1: Write the failing test**

Create a session helper that applies condition instances with unique IDs, then add these focused cases:

```ts
it.each(HINDERED_CONDITION_IDS)(`recognizes Hindered source %s`, (id) => {
  expect(isHinderedCondition(id)).toBe(true);
  expect(
    getSessionMovementRestriction(sessionWithConditions([id]), `hero-1`),
  ).toBe(`hindered`);
});

it.each(IMMOBILE_CONDITION_IDS)(`recognizes Immobile source %s`, (id) => {
  expect(isImmobileCondition(id)).toBe(true);
  expect(
    getSessionMovementRestriction(sessionWithConditions([id]), `hero-1`),
  ).toBe(`immobile`);
});

it(`lets Immobile supersede Hindered regardless of ledger order`, () => {
  expect(
    getSessionMovementRestriction(
      sessionWithConditions([`impedido`, `imovel`]),
      `hero-1`,
    ),
  ).toBe(`immobile`);
  expect(
    getSessionMovementRestriction(
      sessionWithConditions([`imovel`, `impedido`]),
      `hero-1`,
    ),
  ).toBe(`immobile`);
});

it(`returns normal for missing participants and unrelated conditions`, () => {
  expect(getSessionMovementRestriction(createSessionState(), `hero-1`)).toBe(
    `normal`,
  );
  expect(
    getSessionMovementRestriction(
      sessionWithConditions([`vulneravel`]),
      `hero-1`,
    ),
  ).toBe(`normal`);
  expect(isHinderedCondition(`restrito`)).toBe(false);
  expect(isImmobileCondition(`restrito`)).toBe(false);
});
```

Add a public-barrel test asserting `getSessionMovementRestriction` is a function and both Portuguese IDs are recognized through the barrel import.

- [x] **Step 2: Run the focused tests to verify RED**

Run:

```bash
npm test -- --run src/modules/session-state/domain/session-movement-restriction.test.ts src/modules/session-state/index.test.ts
```

Expected: FAIL because the new module and public symbols are absent. Fix test typos only if the failure is not caused by the missing behavior.

- [x] **Step 3: Write the minimal implementation**

Extend `condition-implications.ts` with explicit aliases:

```ts
export const HINDERED_CONDITION_IDS = [
  `impedido`,
  `hindered`,
  `fatigado`,
  `fatigued`,
  `exausto`,
  `exhausted`,
  `caido`,
  `prone`,
  `abatido`,
  `staggered`,
] as const;

export const IMMOBILE_CONDITION_IDS = [
  `imovel`,
  `immobile`,
  `paralisado`,
  `paralyzed`,
] as const;
```

In `session-movement-restriction.ts`, define the closed union `normal | hindered | immobile`, implement the two type-safe `includes` predicates, and return `immobile` if any condition is immobile, otherwise `hindered` if any condition is hindered, otherwise `normal`. Read only the requested participant and never mutate the input. Export all symbols from `src/modules/session-state/index.ts`.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the same focused command. Expected: all movement and barrel tests pass.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state/domain/condition-implications.ts src/modules/session-state/domain/session-movement-restriction.ts src/modules/session-state/domain/session-movement-restriction.test.ts src/modules/session-state/index.ts src/modules/session-state/index.test.ts
git commit -m "feat(session-state): project movement restrictions"
```

### Task 2: Project Staggered as Dazed without changing stronger restrictions

**Files:**

- Modify: `src/modules/session-state/domain/session-action-restriction.ts`
- Modify: `src/modules/session-state/domain/session-action-restriction.test.ts`

**Interfaces:**

- Preserve `SessionActionRestriction = "none" | "dazed" | "stunned"`.
- Add only `abatido` and `staggered` to the Dazed source catalog; stronger `stunned`, asleep and incapacitating conditions continue to win.

- [x] **Step 1: Write the failing test**

Add one parameterized test for `abatido` and `staggered` expecting `dazed`, plus a test applying both `abatido` and `atordoado` expecting `stunned`.

```ts
it.each([`abatido`, `staggered`] as const)(
  `projects %s as Dazed`,
  (conditionId) => {
    expect(
      getSessionActionRestriction(sessionWithCondition(conditionId), `hero-1`),
    ).toBe(`dazed`);
  },
);
```

- [x] **Step 2: Run the action tests to verify RED**

Run `npm test -- --run src/modules/session-state/domain/session-action-restriction.test.ts`. Expected: the new cases fail with the current `none` result.

- [x] **Step 3: Write the minimal implementation**

Add a dedicated `DAZED_CONDITION_IDS` list containing `tonto`, `dazed`, `abatido` and `staggered`, and consult it in the existing second branch. Do not classify every hindered condition as dazed: `fatigado`, `exausto`, `impedido` and `caido` remain action-neutral.

- [x] **Step 4: Run focused tests to verify GREEN**

Run the action restriction command again. Expected: all existing and new tests pass, including the stronger Stunned precedence.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state/domain/session-action-restriction.ts src/modules/session-state/domain/session-action-restriction.test.ts
git commit -m "fix(session-state): derive staggered action restriction"
```

### Task 3: Full verification, Obsidian handoff and publication

**Files:**

- Verify: `docs/superpowers/specs/2026-09-05-session-movement-condition-runtime-design.md`
- Verify: `docs/superpowers/plans/2026-09-05-session-movement-condition-runtime.md`
- Update outside repository: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Session Movement Condition Runtime.md`
- Update outside repository: `README.md`, `00 Índice - Gaps M&M.md`, `02 Mapa De Cobertura Atual.md`, `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `10 Backlog Priorizado - Plataforma M&M.md`, `_Tarefas - Desenvolvimento M&M.md`, `Diário - 2026-09-02 - Investigação M&M.md`

- [x] **Step 1: Run every verification gate freshly**

```bash
npm test -- --run
npm run type
npm run lint
npm run build
npx prettier --check src/modules/session-state/domain/condition-implications.ts src/modules/session-state/domain/session-movement-restriction.ts src/modules/session-state/domain/session-movement-restriction.test.ts src/modules/session-state/domain/session-action-restriction.ts src/modules/session-state/domain/session-action-restriction.test.ts src/modules/session-state/index.ts src/modules/session-state/index.test.ts docs/superpowers/specs/2026-09-05-session-movement-condition-runtime-design.md docs/superpowers/plans/2026-09-05-session-movement-condition-runtime.md
git diff --check
```

Expected: zero test/type/lint/build errors, changed-file Prettier passes, and `git diff --check` is clean. Record any pre-existing non-blocking warnings honestly.

- [x] **Step 2: Review the diff and update Obsidian**

Create the research note with PDF chapter/page, code evidence, the explicit `Restrained` and action-typing limits, RED/GREEN counts, complete gate results and final commit hashes. Link it from README, index, coverage map, condition gaps, backlog, task tracker and diary. Mark stale “choose the next slice” text as superseded by this completed slice, while keeping the next investigation explicit and evidence-based.

- [x] **Step 3: Commit the final code and in-repo documents**

```bash
git add docs/superpowers/specs/2026-09-05-session-movement-condition-runtime-design.md docs/superpowers/plans/2026-09-05-session-movement-condition-runtime.md src/modules/session-state
git commit -m "feat(session-state): complete movement condition runtime"
```

- [ ] **Step 4: Push and verify branch isolation**

```bash
git push origin release/general
git status --short --branch
git rev-parse HEAD origin/release/general origin/main
```

Expected: `release/general` and `origin/release/general` point to the published implementation, the worktree is clean, and `origin/main` remains unchanged.
