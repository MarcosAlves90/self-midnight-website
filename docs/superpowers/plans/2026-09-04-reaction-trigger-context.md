# Contexto explícito para reações — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exigir e transportar o contexto do gatilho para reações, permitindo ataques e salvamentos reativos sem consumir o orçamento do turno.

**Architecture:** O contexto do gatilho será um valor pequeno e serializável no domínio de encontro. O consumidor de ações validará o vínculo entre tipo e gatilho; os motores de ataque/salvamento farão esse preflight antes da rolagem e delegarão o evento sem duplicar regras.

**Tech Stack:** TypeScript, Vitest, domínio funcional existente de encontro, combate e poderes.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-context-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária para reação.
- Manter `EncounterState` e `SessionState` imutáveis e os eventos serializáveis.
- Não inferir gatilhos, prioridades ou limites que o modelo atual não consegue observar.
- Não alterar `origin/main`; publicar somente em `origin/release/general`.
- Executar TDD com RED observável antes da implementação e validar suíte, tipos, lint, formatação, diff e build.

### Task 1: Modelar e validar o contexto de reação

**Files:**
- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/index.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.test.ts`
- Modify: `src/modules/combat-actions/index.test.ts`

**Interfaces:**
- Consumes: `EncounterActionType`, `EncounterEvent`, `applyEncounterEvent` e
  `consumeEncounterAction`.
- Produces: `EncounterReactionTrigger`, evento `spend-action` com
  `reactionTrigger` quando reativo e validação pública do valor.

- [x] **Step 1: Write the failing tests**

Adicionar casos que aceitem uma reação de participante não ativo com
`{ id: "attack-1", kind: "targeted" }`, confirmem `changed: false`, saldo
inalterado e o trigger no evento retornado. Adicionar casos que rejeitem trigger
ausente, `id` vazio, `kind` vazio e trigger anexado a ação `standard`.

```ts
const reactionTrigger = { id: "attack-1", kind: "targeted" };

it("requires an explicit trigger without spending a slot", () => {
  const result = consumeEncounterAction(
    startedEncounter(),
    "villain-1",
    "reaction",
    undefined,
    reactionTrigger,
  );

  expect(result.action).toEqual({
    type: "spend-action",
    participantId: "villain-1",
    actionType: "reaction",
    reactionTrigger,
  });
  expect(result.encounter.actionsByParticipant["villain-1"]).toEqual({
    standard: 1,
    move: 1,
    free: 1,
  });
});

it.each([
  ["missing trigger", undefined],
  ["empty trigger id", { id: "", kind: "targeted" }],
  ["empty trigger kind", { id: "attack-1", kind: "" }],
] as const)("rejects reaction with %s", (_label, trigger) => {
  expect(() =>
    consumeEncounterAction(startedEncounter(), "villain-1", "reaction", undefined, trigger),
  ).toThrow();
});
```

- [x] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/index.test.ts src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: FAIL porque o evento não possui campo de trigger e o consumidor não
aceita o quinto argumento/contexto.

- [x] **Step 3: Write minimal implementation**

Adicionar `EncounterReactionTrigger` com `id`/`kind`; validar ambos no
agregado. Acrescentar `reactionTrigger` opcional ao evento, exigir o campo
quando `actionType` for `reaction` e rejeitá-lo nas demais ações. Estender
`consumeEncounterAction` e seu preflight com o quinto argumento opcional,
preservando a chamada de reação fora do turno.

- [x] **Step 4: Run focused tests to verify they pass**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/index.test.ts src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: PASS com reação contextual, sem redução de orçamento e rejeições
determinísticas.

### Task 2: Liberar reação nos motores de ataque, salvamento e poderes

**Files:**
- Modify: `src/modules/combat-actions/domain/execute-attack.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.test.ts`

**Interfaces:**
- Consumes: `EncounterReactionTrigger` e o quinto argumento contextual da
  ação.
- Produces: requests de execução com `reactionTrigger?`, resolução reativa
  fora do turno e orçamento preservado.

- [x] **Step 5: Write the failing tests**

Adicionar uma execução de ataque e uma de salvamento por participante não
ativo com `actionType: "reaction"` e trigger explícito; esperar resolução,
evento contextual e orçamento intacto. Adicionar regressões para reação sem
trigger e uma regra de poder que encaminhe o trigger.

- [x] **Step 6: Run tests to verify they fail**

Run: `npm test -- --run src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: FAIL porque os validadores atuais rejeitam `reaction` como ação de
turno e os requests de poder não têm campo para transportar o trigger.

- [x] **Step 7: Write minimal implementation**

Aceitar `reaction` nos requests de ataque/salvamento somente com trigger
validado, encaminhar o trigger ao `consumeEncounterAction` e manter o
preflight de sessão antes do roller. Acrescentar `reactionTrigger?` às regras
de poder, permitir o campo opcional na validação e copiá-lo para os requests
dos motores. Não alterar os caminhos `standard`, `move`, `full` ou `free`.

- [x] **Step 8: Run tests to verify they pass**

Run: `npm test -- --run src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: PASS com ações reativas fora do turno, trigger obrigatório e nenhum
consumo de saldo.

- [x] **Step 9: Run repository validation**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check .`, `git diff --check` e `npm run build`.

Expected: suíte, tipos e build aprovados; lint sem erros, preservando apenas
avisos preexistentes documentados.

- [x] **Step 10: Update SDD and Obsidian ledger**

Criar `.superpowers/sdd/2026-09-04-reaction-trigger-context/progress.md` com
fonte, RED/GREEN, testes, limites e hash final. Acrescentar a fatia às sete
notas do vault `6.1 [AI SYSTEM]`, com capítulo/página, evidência de código,
contagem final, wikilinks existentes e commit publicado.

- [x] **Step 11: Commit and push**

```bash
git add docs/superpowers/specs/2026-09-04-reaction-trigger-context-design.md docs/superpowers/plans/2026-09-04-reaction-trigger-context.md src/modules/encounter-state src/modules/combat-actions src/modules/power-uses
git commit -m "feat(combat): add explicit reaction trigger context"
git push origin release/general
```

Após obter o hash, substituir o placeholder no SDD e nas notas, marcar este
plano como concluído e publicar o commit documental.
