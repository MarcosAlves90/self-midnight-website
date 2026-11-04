# Ocorrência registrada de gatilho de reação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exigir que toda reação use uma circunstância previamente registrada no encontro.

**Architecture:** O agregado de encontro mantém um ledger opcional indexado pelo `reactionTrigger.id`. Um evento explícito registra a ocorrência; o preflight compartilhado valida existência e igualdade do payload antes de qualquer resolução.

**Tech Stack:** TypeScript, Vitest, reducer funcional do encontro e executores de combate.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-occurrence-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária; Cap. 6, p. 195.
- Reações continuam sem consumir standard/move/free e podem repetir com o mesmo registro.
- Falhas de ledger devem ocorrer antes do roller, sem mutação de estado.
- Preservar carregamento de estados antigos sem ledger, mas exigir registro para novas reações.
- Não criar detecção automática, catálogo fechado, autorização, persistência ou UI nesta fatia.
- Não alterar `origin/main`; publicar somente em `origin/release/general`.

### Task 1: Adicionar ledger de ocorrências ao agregado

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`

**Interfaces:**

- Consumes: `EncounterReactionTrigger` completo.
- Produces: `EncounterEvent` `record-reaction-trigger` e
  `EncounterState.reactionTriggersById?`.

- [x] **Step 1: Write the failing test**

Adicionar um evento de registro para participante existente e esperar uma
entrada imutável em `reactionTriggersById`. Adicionar casos para estado não
iniciado, id duplicado e participante inexistente.

```ts
const trigger = {
  id: "attack-1",
  kind: "attacked",
  participantId: "bob",
};
const result = apply(state, { type: "record-reaction-trigger", trigger });

expect(result.changed).toBe(true);
expect(result.state.reactionTriggersById).toEqual({ "attack-1": trigger });
expect(state.reactionTriggersById).toBeUndefined();
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: FAIL porque o evento e o ledger não existem no contrato atual.

- [x] **Step 3: Write minimal implementation**

Adicionar a variante discriminada, o campo opcional e a transição que valida
encontro iniciado, trigger, participante e id único. Clonar o ledger em
`cloneState` e preservar a imutabilidade.

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: PASS nos registros válidos e nas falhas determinísticas.

### Task 2: Exigir ocorrência no preflight de reação

**Files:**

- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.test.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`

**Interfaces:**

- Consumes: `EncounterState.reactionTriggersById?` e trigger do request.
- Produces: erro `reaction trigger was not recorded` para id ausente e
  `reaction trigger does not match recorded event` para payload divergente.

- [x] **Step 5: Write the failing test**

Adicionar reação com trigger válido mas sem registro, esperando rejeição; em
seguida registrar o trigger, executar a reação e repetir a execução para
confirmar que o mesmo registro continua utilizável.

```ts
expect(() =>
  consumeEncounterAction(
    startedEncounter(),
    "villain-1",
    "reaction",
    undefined,
    trigger,
  ),
).toThrow("reaction trigger was not recorded");

const recorded = apply(startedEncounter(), {
  type: "record-reaction-trigger",
  trigger,
}).state;
const first = consumeEncounterAction(
  recorded,
  "villain-1",
  "reaction",
  undefined,
  trigger,
);
const second = consumeEncounterAction(
  first.encounter,
  "villain-1",
  "reaction",
  undefined,
  trigger,
);
expect(second.encounter.actionsByParticipant["villain-1"]).toEqual({
  standard: 1,
  move: 1,
  free: 1,
});
```

- [x] **Step 6: Run tests to verify they fail**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: o caso sem registro passa indevidamente e o evento atual não tem
ledger para comparação.

- [x] **Step 7: Write minimal implementation**

Depois da validação estrutural e da identidade do participante, localizar o
registro por `id`, exigir igualdade de `kind` e `participantId` e lançar os
erros determinísticos. Reutilizar essa guarda em `applyEncounterEvent` para
que o reducer também não aceite payload divergente.

- [x] **Step 8: Run tests to verify they pass**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: PASS para registro válido/repetível e rejeição pré-consumo para
ausência ou divergência.

### Task 3: Migrar executores e fechar a fatia

**Files:**

- Modify: `src/modules/combat-actions/domain/execute-attack.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.test.ts`
- Modify: `src/modules/combat-actions/index.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`
- Create: `.superpowers/sdd/2026-09-04-reaction-trigger-occurrence/progress.md`
- Modify: seven notes in `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]`

**Interfaces:**

- Consumes: reações válidas com evento `record-reaction-trigger` anterior.
- Produces: ataque, salvamento e poderes preservam o ledger e falham antes do
  roller quando o trigger não foi emitido.

- [x] **Step 9: Write the failing test**

Atualizar cada fixture de reação para registrar o trigger antes da execução e
adicionar no mínimo um ataque e um salvamento sem registro com roller espiado.

- [x] **Step 10: Run tests to verify they fail**

Run: `npm test -- --run src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: reações antigas sem registro falham pelo novo contrato; casos sem
registro ainda alcançam a resolução se o preflight não consultar o ledger.

- [x] **Step 11: Write minimal implementation**

Manter wrappers sem lógica própria: todos devem encaminhar o trigger existente
ao preflight comum, e os testes devem preparar o ledger via
`record-reaction-trigger`.

- [x] **Step 12: Run repository validation**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <arquivos da fatia>`, `git diff --check` e `npm run build`.

Expected: suíte, tipos, formatação e build aprovados; lint sem erros e apenas
avisos preexistentes documentados.

- [x] **Step 13: Update SDD and Obsidian ledger**

Registrar a fonte, RED/GREEN, contagens, limites, próximo gap e hashes nos sete
ledgers e no SDD.

- [x] **Step 14: Commit and push**

```bash
git add docs/superpowers/specs/2026-09-04-reaction-trigger-occurrence-design.md docs/superpowers/plans/2026-09-04-reaction-trigger-occurrence.md src/modules/encounter-state src/modules/combat-actions src/modules/power-uses
git commit -m "feat(encounter): record reaction trigger occurrences"
git push origin release/general
```

## Publication

- Functional commit: `ab81873`, published to `origin/release/general`.
- SDD and Obsidian ledgers were updated with the functional commit; the
  documentation commit follows after this ledger entry.
