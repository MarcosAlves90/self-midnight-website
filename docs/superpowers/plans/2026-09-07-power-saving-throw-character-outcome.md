# Power Saving Throw Character Outcome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Fazer o boundary de power representar falha automática de salvamento de personagem sem rolagem ou consequência numérica fabricada.

**Architecture:** Criar um executor paralelo em `power-uses` que pré-faz o check de Absent Ability, delega requests elegíveis ao executor atual e, no ramo automático, consome ação/modificadores temporários e retorna um envelope discriminado. Extrair apenas as validações/derivação compartilhadas necessárias para não duplicar regras de power.

**Tech Stack:** TypeScript, Vitest, barrels de domínio e documentação Markdown/Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-07-power-saving-throw-character-outcome-design.md`

## Global Constraints

- Fonte normativa: PDF inglês, Cap. 3, p. 109 e Cap. 6, p. 149.
- O executor legado permanece compatível.
- O ramo automático não cria `SavingThrowResolution`, d20, grau ou consequência.
- Ação e modificadores temporários são consumidos uma única vez no ramo automático.
- A integração posterior de Affliction/Damage/Weaken deve tratar o ramo automático explicitamente.

### Task 1: Provar o contrato no boundary de power

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

**Interfaces:**

- Produces `executePowerSavingThrowWithSessionOutcome` and
  `PowerSavingThrowWithSessionOutcomeResult`.

- [x] **Step 1: Write the failing test**

Adicionar testes para Fortitude com VIG ausente, Resistance com VIG ausente,
request elegível e request sem ficha. No caso automático, usar roller `vi.fn`,
verificar `kind`, `absentAbilities`, ausência de `resolution`, action spend e
roller com zero chamadas.

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts src/modules/power-uses/index.test.ts`

Expected: FAIL porque a função e o tipo ainda não são exportados.

### Task 2: Extrair contexto comum e implementar o ramo automático

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw-with-session.ts`

**Interfaces:**

- `validatePowerSavingThrowRequest(request)` valida o contrato atual.
- `getPowerSavingThrowEffect(request)` devolve o efeito após validar action/reaction.
- `createPowerSavingThrowRequest(request, effect)` materializa a request de salvamento.
- `executePowerSavingThrowWithSessionOutcome(...)` devolve:

```ts
type PowerSavingThrowWithSessionOutcomeResult =
  | { kind: "resolved"; use: PowerSavingThrowWithSessionResult }
  | {
      kind: "automatic-failure";
      request: PowerSavingThrowWithSessionRequest;
      powerId: string;
      effectId: string;
      effect: PowerEffectProfile;
      savingThrow: SavingThrowRequest;
      absentAbilities: readonly AbsentAbilityId[];
      outcome: "failed";
      explanation: string;
      encounter: EncounterState;
      action: EncounterEvent;
      session: SessionState;
      events: readonly SessionEvent[];
    };
```

- [x] **Step 1: Reuse the extracted validation/context helpers**

Fazer `executePowerSavingThrow` usar os helpers sem alterar sua saída. O novo
executor deve validar o efeito antes de consultar ausência ou consumir ação.

- [x] **Step 2: Preflight without consuming state**

Construir um request de personagem com os modifiers externos, chamar o helper
de Absent Ability e, se não houver ausência, delegar uma única vez ao executor
existente.

- [x] **Step 3: Consume the automatic-failure action**

Somente no ramo automático, consumir temporários, criar o modificador canônico,
materializar `SavingThrowRequest` e chamar `consumeEncounterAction`; nunca
chamar `executeSavingThrow` ou o roller.

- [x] **Step 4: Run focused GREEN tests**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts`

Expected: casos automáticos e legados passam, com uma única ação e zero
rolagens no ramo automático.

### Task 3: Publicar o contrato sem migrar consequências

**Files:**

- Modify: `src/modules/power-uses/index.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] **Step 1: Export function and types**

Expor o executor paralelo e a união discriminada pelo barrel.

- [x] **Step 2: Protect existing consumers**

Rodar os testes de power/consequência e confirmar que nenhum consumidor antigo
precisa aceitar `resolution` ausente, pois a função antiga não mudou.

- [x] **Step 3: Run related regression**

Run: `npx vitest run src/modules/power-uses src/modules/combat-actions src/modules/combat-consequences`

Expected: PASS sem mudança de comportamento legado.

### Task 4: Atualizar Obsidian e publicar

**Files:**

- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Power Saving Throw Character Outcome.md`
- Modify: pesquisa de salvamento, README, índice, mapa, gaps/backlog, tarefas e diário.

- [x] **Step 1: Registrar fonte e limite**

Documentar que Affliction exige grau para consequência, e que a nova união
deliberadamente não aplica consequência quando a fonte não fornece esse grau.

- [x] **Step 2: Run all verification gates**

Run `npm test`, `npm run type`, `npm run lint`, Prettier, `npm run build` e
`git -c core.whitespace=cr-at-eol diff --check`.

- [x] **Step 3: Commit and push**

Publicar em `origin/release/general` e verificar `origin/main` preservada.

## Evidence

- TDD RED: foco/barrel falharam antes da API existir; GREEN: 57 testes.
- Regressão power/ações/consequências: 78 arquivos, 892 testes.
- Suíte integral: 207 arquivos, 2.098 testes.
- `npm run type`, `npm run lint`, Prettier, `npm run build` e `git diff
  --check` aprovados.
- O ramo automático não atribui grau à falha nem aplica consequência; essa
  integração permanece como próxima fatia explícita.
