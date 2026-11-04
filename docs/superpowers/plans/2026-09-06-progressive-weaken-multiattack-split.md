# Progressive Weaken em Multiattack e Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produzir agendas persistentes de `Progressive Weaken` por alvo nos wrappers `Multiattack` e `Split`, preservando o rank reduzido do `Split`.

**Architecture:** Centralizar no módulo de agendas o cálculo do próximo turno do alvo e uma fábrica orientada ao encontro. Os wrappers compostos apenas elegem resoluções elegíveis e agregam a agenda no resultado por alvo e no resultado total; o ledger/avanço de turno existente continua consumindo a agenda.

**Tech Stack:** TypeScript, Vitest, Next.js, ESLint, Prettier.

**Spec:** `docs/superpowers/specs/2026-09-06-progressive-weaken-multiattack-split-design.md`

## Global Constraints

- Usar o PDF primário em inglês, Cap. 6, pp. 186, 195 e 196, como fonte normativa.
- Não alterar a semântica existente de `Concentration`, `Homing`, `Reaction`, `Secondary Effect` ou `Progressive Simultaneous`.
- Não executar a manutenção durante o ataque inicial; somente produzir uma agenda.
- Toda agenda deve usar os dados de resistência e alvo da resolução inicial.
- No `Split`, o request persistido deve conter o rank efetivamente alocado ao alvo.
- Testar antes de implementar e publicar somente depois dos gates completos.

---

### Task 1: Fixar os contratos de agenda nos testes compostos

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

**Interfaces:**

- Consumes: `executePowerMultiattackWithWeaken` e `executePowerSplitWithWeaken`.
- Produces: expectativas para `progressiveWeakenSchedule` por alvo e `progressiveWeakenSchedules` agregado.

- [x] **Step 1: Write the failing tests**

Adicionar um caso de `Multiattack + Progressive` com dois hits que falham no
salvamento e verificar duas agendas, uma para cada `targetId`, com vencimento
no turno de cada alvo. Adicionar um caso equivalente de `Split + Progressive`
e verificar que `schedule.request.power.rank` é `[2, 3]`, enquanto o poder
original continua rank 5.

- [x] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

Expected: os novos casos falham porque os wrappers ainda rejeitam o modificador
`progressiva` antes de rolar.

- [x] **Step 3: Replace obsolete rejection expectations**

Remover apenas a expectativa de rejeição de `Progressive`; manter a expectativa
de rejeição de `Concentration` e as verificações de que entradas inválidas não
consomem rolagem ou ação.

- [x] **Step 4: Run focused tests again**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

Expected: os novos casos continuam vermelhos, agora por propriedade ausente ou
por nenhuma agenda produzida, confirmando que a falha é de implementação.

### Task 2: Centralizar a fábrica orientada ao encontro

**Files:**

- Modify: `src/modules/power-uses/domain/progressive-weaken-schedule.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**

- Consumes: `EncounterState`, `ProgressivePowerWeakenRequest` e a regra atual de
  iniciativa.
- Produces: `getNextProgressiveWeakenDueTurnKey` e
  `createProgressivePowerWeakenScheduleForEncounter` no módulo de agenda.

- [x] **Step 1: Add the shared factory**

Mover o cálculo de turno para `progressive-weaken-schedule.ts` e implementar:

```ts
export function createProgressivePowerWeakenScheduleForEncounter(
  request: ProgressivePowerWeakenRequest,
  encounter: EncounterState,
): ProgressivePowerWeakenSchedule {
  const initialTurnKey = `${encounter.round}:${request.actorId}`;
  return createProgressivePowerWeakenSchedule(
    request,
    initialTurnKey,
    getNextProgressiveWeakenDueTurnKey(encounter, request.targetId),
  );
}
```

- [x] **Step 2: Update existing consumers**

Fazer o executor single-target e o executor `Simultaneous` importarem o helper
do módulo de agenda; remover a implementação duplicada do cálculo de turno.

- [x] **Step 3: Export the public schedule helpers**

Exportar os helpers novos pelo índice de `power-uses` junto das demais fábricas
de agenda.

- [x] **Step 4: Run schedule and regression tests**

Run: `npx vitest run src/modules/power-uses/domain/progressive-weaken-schedule.test.ts src/modules/power-uses/domain/execute-power-attack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-simultaneous-weaken.test.ts`

Expected: PASS; nenhuma mudança de comportamento nos executores já cobertos.

### Task 3: Produzir agendas no Multiattack

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`

**Interfaces:**

- Consumes: resolução por alvo de `executePowerMultiattack` e fábrica compartilhada.
- Produces: `progressiveWeakenSchedule?` em cada resultado de alvo e
  `progressiveWeakenSchedules` no resultado agregado.

- [x] **Step 1: Add the target/aggregate fields**

Adicionar os campos opcionais/agregados sem remover campos existentes de
`Secondary Effect`.

- [x] **Step 2: Remove only the Progressive rejection**

Retirar a exceção específica de `progressiva`; manter a validação de
`Concentration`.

- [x] **Step 3: Create one schedule after each eligible resolution**

Depois de `resolvePowerWeakenAfterHit`, criar a agenda somente quando o status
for `weakened`, `weakenedTrait.progressive` for `true` e o modificador estiver
presente. Usar `multiattack.encounter` e preservar o rank original.

- [x] **Step 4: Run the Multiattack tests**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

Expected: PASS, incluindo agenda por alvo e rejeição de `Concentration`.

### Task 4: Produzir agendas no Split com rank reduzido

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-split-weaken.ts`

**Interfaces:**

- Consumes: resolução por alvo de `executePowerSplitAttack` e rank alocado.
- Produces: agendas por alvo cujo `request.power.rank` corresponde ao rank
  daquele ataque.

- [x] **Step 1: Add the target/aggregate fields**

Adicionar os mesmos campos de agenda usados pelo `Multiattack` no resultado de
`Split`.

- [x] **Step 2: Remove only the Progressive rejection**

Retirar a exceção de `progressiva`, mantendo `Concentration` rejeitada.

- [x] **Step 3: Snapshot the allocated rank**

Ao criar o `ProgressivePowerWeakenRequest`, usar
`{ ...request.power, rank: attack.rank }`; manter `traitId`, resistência,
intangibilidade e actor/target originais.

- [x] **Step 4: Run the Split tests**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-attack-split-weaken.test.ts`

Expected: PASS, incluindo ranks `[2, 3]` nas agendas e rejeição de
`Concentration`.

### Task 5: Integrar, verificar e publicar

**Files:**

- Modify: `docs/superpowers/plans/2026-09-06-progressive-weaken-multiattack-split.md`
- Modify: Obsidian vault notes under `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]`

**Interfaces:**

- Consumes: testes focados, suíte, typecheck, lint, build e documentação de
  cobertura.
- Produces: commit publicado em `origin/release/general` e registro Obsidian.

- [x] **Step 1: Run all verification gates**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check <changed files>`, `npm run build` e `git -c core.whitespace=cr-at-eol diff --check`.

Expected: testes, typecheck, build, Prettier e diff check passam; lint termina
sem erros, podendo manter os quatro avisos legados já documentados.

- [x] **Step 2: Update the Obsidian knowledge base**

Registrar fonte, evidência, implementação, limites, validação, commit e links
para as notas relacionadas; atualizar índice, mapa, backlog e diário sem
duplicar entradas existentes.

- [x] **Step 3: Commit and push**

```bash
git add src docs/superpowers
git commit -m "feat: schedule progressive multiattack and split weaken"
git push origin release/general
```

- [x] **Step 4: Verify publication**

Run: `git status --short --branch && git ls-remote origin refs/heads/main refs/heads/release/general`

Expected: working tree limpo, `release/general` no novo commit e
`origin/main` inalterada.
