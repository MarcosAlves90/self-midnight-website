# Participante do gatilho de reação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Impedir que um trigger de reação seja usado para um participante diferente do executor.

**Architecture:** O `EncounterReactionTrigger` recebe `participantId` como identidade do usuário da reação. O preflight comum do encontro valida a identidade antes da resolução; ataques, salvamentos e poderes apenas encaminham o mesmo objeto.

**Tech Stack:** TypeScript, Vitest, domínio funcional de encontro e combate.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-subject-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária; Cap. 6, p. 195.
- Não consumir orçamento de ações para reação e não mutar request, trigger ou estado.
- Rejeitar trigger inválido ou pertencente a outro participante antes do roller.
- Não criar catálogo fechado de `kind`, detecção narrativa, persistência ou UI.
- Não alterar `origin/main`; publicar somente em `origin/release/general`.

### Task 1: Evoluir e validar o trigger observado

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.test.ts`

**Interfaces:**

- Consumes: `EncounterEvent` com `actionType: "reaction"`.
- Produces: `EncounterReactionTrigger { id, kind, participantId }` validado.

- [x] **Step 1: Write the failing test**

Adicionar `participantId` aos triggers válidos e um caso que passe um trigger
sem esse campo para `applyEncounterEvent`, esperando
`reaction trigger participant id must be a non-empty string`.

```ts
expect(() =>
  applyEncounterEvent(startedEncounter, {
    type: "spend-action",
    participantId: "villain-1",
    actionType: "reaction",
    reactionTrigger: { id: "attack-1", kind: "attacked" } as never,
  }),
).toThrow("reaction trigger participant id must be a non-empty string");
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: FAIL porque o validador atual só exige `id` e `kind`.

- [x] **Step 3: Write minimal implementation**

Adicionar `participantId: string` à interface, incluir o campo na lista de
propriedades próprias e validar sua não-vacuidade. Atualizar fixtures e
expectativas de eventos para o novo contrato.

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts`

Expected: PASS, incluindo reações válidas com o participante identificado.

### Task 2: Bloquear identidade divergente antes da resolução

**Files:**

- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.test.ts`
- Modify: `src/modules/combat-actions/index.test.ts`

**Interfaces:**

- Consumes: participante executor + `EncounterReactionTrigger` validado.
- Produces: preflight comum com erro
  `reaction trigger participant does not match action participant`.

- [x] **Step 5: Write the failing test**

Adicionar ataque reativo de `villain-1` com trigger cujo `participantId` é
`hero-1`, esperando erro antes do roller, sem alterar o encontro. Repetir a
expectativa no salvamento ou na fachada comum e atualizar todos os eventos
esperados para preservar `participantId`.

```ts
const rollD20 = vi.fn(() => 15);

expect(() =>
  executeAttack(
    createStartedEncounter(),
    executionRequest({
      actionType: "reaction",
      reactionTrigger: {
        id: "attack-1",
        kind: "attacked",
        participantId: "hero-1",
      },
      attack: { ...attack, attackerId: "villain-1", targetId: "hero-1" },
    }),
    rollD20,
  ),
).toThrow("reaction trigger participant does not match action participant");
expect(rollD20).not.toHaveBeenCalled();
```

- [x] **Step 6: Run tests to verify they fail**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/combat-actions/index.test.ts`

Expected: o teste divergente passa indevidamente e os fixtures antigos não
possuem a identidade exigida.

- [x] **Step 7: Write minimal implementation**

Depois de `validateEncounterReactionTrigger`, comparar o `participantId` do
trigger com o participante da ação e lançar o erro determinístico. Não
duplicar a comparação em `executeAttack` ou `executeSavingThrow`.

- [x] **Step 8: Run tests to verify they pass**

Run: `npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/combat-actions/index.test.ts`

Expected: PASS; reações correspondentes continuam fora do turno e sem
consumo, enquanto identidade divergente falha antes do roller.

### Task 3: Confirmar propagação nos poderes e fechar a fatia

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`
- Create: `.superpowers/sdd/2026-09-04-reaction-trigger-subject/progress.md`
- Modify: seven notes in `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]`

**Interfaces:**

- Consumes: `PowerAttackRule`/`PowerSavingThrowRule` com trigger identificado.
- Produces: ataques e salvamentos por poder preservando a identidade no
  preflight e no evento emitido.

- [x] **Step 9: Write the failing test**

Atualizar os testes de reação dos dois executores para fornecer
`participantId`; adicionar um caso por poder com identidade incompatível e
roller espiado.

- [x] **Step 10: Run tests to verify they fail**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: o contrato sem identidade falha na compilação/validação e o caso
divergente ainda não é rejeitado pelo preflight atual.

- [x] **Step 11: Write minimal implementation**

Manter os wrappers sem lógica nova: a identidade deve atravessar o request e
ser decidida uma única vez em `assertEncounterActionAllowed`.

- [x] **Step 12: Run repository validation**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <arquivos da fatia>`, `git diff --check` e `npm run build`.

Expected: suíte, tipos, formatação e build aprovados; lint sem erros e apenas
avisos preexistentes documentados.

- [x] **Step 13: Update SDD and Obsidian ledger**

Registrar fonte, RED/GREEN, contagens, limites e hash final no SDD e nas sete
notas, preservando wikilinks e marcando a próxima fatia.

- [x] **Step 14: Commit and push**

```bash
git add docs/superpowers/specs/2026-09-04-reaction-trigger-subject-design.md docs/superpowers/plans/2026-09-04-reaction-trigger-subject.md src/modules/encounter-state src/modules/combat-actions src/modules/power-uses
git commit -m "feat(combat): bind reaction triggers to participants"
git push origin release/general
```

## Publication

- Functional commit: `ccae884`, published to `origin/release/general`.
- SDD and Obsidian ledgers were updated with the functional commit; the
  documentation commit follows after this ledger entry.
