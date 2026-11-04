# Elegibilidade de alvo para reparo explícito de Weaken Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Impedir que `Restorative` e `Reversible` reparem consequências de `Weaken` em objetos sem autorização explícita para afetar objetos.

**Architecture:** Reutilizar a guarda de elegibilidade já existente em `power-object-target.ts`. Os executores continuam responsáveis por suas regras específicas; não será criado um novo evento nem uma nova abstração de reparo.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next build.

**Spec:** `docs/superpowers/specs/2026-09-06-explicit-weaken-repair-targets-design.md`

## Global Constraints

- A fonte normativa é o PDF inglês de M&M, Cap. 6, pp. 149, 186–187 e 209.
- A política `manual` continua sendo uma exceção à recuperação automática, não ao reparo explícito.
- A validação deve ocorrer antes de consumo de ação e mutação.
- Não inferir `Toughness` pelo tipo do participante.
- Não tocar `origin/main`; a publicação é em `origin/release/general`.

---

### Task 1: Guardas de alvo e regressões TDD

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-cure-restorative.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-restorative.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-reversible.ts`
- Modify: `src/modules/power-uses/domain/execute-power-reversible.test.ts`

**Interfaces:**

- Consumes: `assertPowerTargetCanBeUsedOnObject(session, power, effectId, targetId, message, nonObjectMessage)`.
- Produces: os dois executores rejeitam alvo `object` sem autorização antes de consumir ação; a API de reparo existente permanece inalterada.

- [ ] **Step 1: Write the failing tests**

Adicionar aos testes de `Restorative` um participante `object-1` com um
`WeakenedTrait` manual e verificar que uma request sem modificador
`afeta-objetos` lança `power cure restorative requires afeta-objetos for object target` e preserva a ação padrão.

Adicionar aos testes de `Reversible` um participante `object-1` com uma
consequência do próprio efeito e verificar que uma request sem modificador
`afeta-objetos` lança `power reversible requires afeta-objetos for object target` e não altera a sessão.

Adicionar um caso permitido com `afeta-apenas-objetos` para demonstrar que o
reparo explícito de um objeto autorizado continua funcionando e um caso de
personagem com o mesmo modificador para preservar a restrição.

- [ ] **Step 2: Run focused tests to verify RED**

Run:

```bash
npx vitest run src/modules/power-uses/domain/execute-power-cure-restorative.test.ts src/modules/power-uses/domain/execute-power-reversible.test.ts
```

Expected: the new object-target tests fail because the current executors do
not yet invoke the shared guard; existing tests remain otherwise green.

- [ ] **Step 3: Write the minimal implementation**

Import `assertPowerTargetCanBeUsedOnObject` in each executor and call it after
the actor/target participant checks and before locating/removing the tracked
consequence or consuming the encounter action:

```ts
assertPowerTargetCanBeUsedOnObject(
  session,
  request.power,
  request.rule.effectId,
  request.targetId,
  "power cure restorative requires afeta-objetos for object target",
  "power cure restorative affects only objects",
);
```

Use the analogous `power reversible ...` messages in the reversible executor.

- [ ] **Step 4: Run focused tests to verify GREEN**

Run the same `npx vitest run` command and expect all focused tests to pass.

- [ ] **Step 5: Refactor only if tests stay green**

Remove no existing behavior and keep the helper call local to each executor;
do not introduce a wrapper whose only purpose is to hide the two messages.

### Task 2: Obsidian evidence, full verification and publication

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Weaken Object Recovery Policy.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`

**Interfaces:**

- Consumes: resultado dos testes focados, PDF inglês e diff do código.
- Produces: registro rastreável da regra, evidência, commit e próximo gap.

- [ ] **Step 1: Update the knowledge base**

Registrar que os dois produtores de reparo agora usam a guarda compartilhada,
que `manual` continua reparável explicitamente e que não foi inferido
`Toughness` pelo tipo do participante. Adicionar wikilinks e tags existentes.

- [ ] **Step 2: Run the full verification gates**

Run the repository’s existing commands for the full Vitest suite, typecheck,
lint, build, Prettier and `git -c core.whitespace=cr-at-eol diff --check`.
Report the exact counts and any pre-existing warnings.

- [ ] **Step 3: Commit and publish**

```bash
git add src/modules/power-uses/domain docs/superpowers/specs/2026-09-06-explicit-weaken-repair-targets-design.md docs/superpowers/plans/2026-09-06-explicit-weaken-repair-targets.md
git commit -m "fix: guard explicit weaken repairs on objects"
git push origin release/general
```

- [ ] **Step 4: Verify remote state**

Confirm `git status --short --branch`, `git rev-parse HEAD` and
`git ls-remote --heads origin refs/heads/release/general refs/heads/main`.
The release branch must contain the commit and `origin/main` must be
unchanged.
