# Secondary Effect Schedule Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persistir, atrasar e consumir de forma idempotente as agendas de Secondary Effect que o motor já produz.

**Architecture:** Uma fila pura em `power-uses` fornece identidade determinística, vencimento e consumo sem conhecer a implementação dos efeitos. `advanceEncounterTurn` integra essa fila e despacha a união discriminada para os executores existentes; os compositores passam a devolver também uma projeção pronta para enfileiramento, mantendo seus campos públicos anteriores.

**Tech Stack:** TypeScript, Vitest, domínio funcional imutável, npm scripts do projeto.

**Spec:** `docs/superpowers/specs/2026-09-04-secondary-effect-schedule-design.md`

## Global Constraints

- Usar a fonte primária em inglês: Secondary Effect ocorre na rodada seguinte, no fim do turno do atacante, com resistência normal e sem novo ataque; efeitos secundários não acumulam.
- Não adicionar dependências, banco, timer escondido ou integração de UI.
- Preservar os campos de schedule legados e `origin/main`.
- A fila deve ser imutável, determinística, substituível por identidade e consumida uma única vez.
- Publicar commits funcionais e documentais em `origin/release/general`.

---

### Task 1: Criar o ledger puro de schedules

**Files:**
- Create: `src/modules/power-uses/domain/secondary-effect-schedule.ts`
- Create: `src/modules/power-uses/domain/secondary-effect-schedule.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**
- Consumes: `SecondaryDamageResistanceRequest`, `SecondaryAfflictionRequest`, `SecondaryWeakenRequest`.
- Produces: `SecondaryEffectSchedule`, `SecondaryEffectScheduleState`, `createSecondaryEffectSchedule`, `enqueueSecondaryEffectSchedules`, `consumeSecondaryEffectSchedules`.

- [x] **Step 1: Write the failing test**

  Criar requests mínimos de Damage e Weaken com `initialTurnKey: "1:alice"`. Verificar que uma agenda criada para Damage recebe id determinístico e `dueTurnKey: "2:alice"`; enfileirar a mesma agenda duas vezes deve deixar uma entrada. Enfileirar outra agenda da mesma origem/alvo deve substituir a anterior e preservar o novo vencimento. Enfileirar Weaken para outro alvo deve manter duas entradas.

- [x] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/power-uses/domain/secondary-effect-schedule.test.ts`

  Expected: FAIL porque o módulo e as operações de fila ainda não existem.

- [x] **Step 3: Write minimal implementation**

  Definir união discriminada por `kind`, derivar a chave de identidade do `use` e converter `initialTurnKey` no próximo round. Validar estado/lista/chaves antes de mutar. `enqueueSecondaryEffectSchedules` substituirá a entrada com o mesmo `id`; `consumeSecondaryEffectSchedules` retornará `{ due, state }`, removendo apenas coincidências exatas.

- [x] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/power-uses/domain/secondary-effect-schedule.test.ts`

  Expected: PASS.

- [x] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses/domain/secondary-effect-schedule.ts src/modules/power-uses/domain/secondary-effect-schedule.test.ts src/modules/power-uses/index.ts
  git commit -m "feat(power-uses): add secondary effect schedule ledger"
  git push origin release/general
  ```

### Task 2: Expor schedules pelos compositores existentes

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-damage.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split-damage.ts`
- Modify: testes dos quatro compositores

**Interfaces:**
- Consumes: `createSecondaryEffectSchedule`.
- Produces: `secondaryEffectSchedules` em cada resultado, além dos arrays legados.

- [x] **Step 1: Write the failing test**

  Acrescentar aos testes de cada compositor uma expectativa de que um hit com `efeito-secundario` expõe um schedule com `dueTurnKey` no round seguinte e que miss não expõe entrada. Manter as expectativas existentes sobre `secondaryEffects`, `secondaryAfflictions` e `secondaryWeakens`.

- [x] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-split-damage.test.ts`

  Expected: FAIL porque os resultados ainda não têm `secondaryEffectSchedules`.

- [x] **Step 3: Write minimal implementation**

  Ao criar cada request secundário existente, criar também sua entrada discriminada. Retornar os novos arrays sempre, inclusive vazios. Não alterar os requests legados, a ordem dos ataques ou a resolução imediata.

- [x] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-split-damage.test.ts`

  Expected: PASS.

- [x] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses/domain/execute-power-attack-multiattack-damage.ts src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts src/modules/power-uses/domain/execute-power-attack-split-damage.ts src/modules/power-uses/domain/execute-power-attack-multiattack-damage.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-split-damage.test.ts
  git commit -m "feat(power-uses): expose secondary effect schedules"
  git push origin release/general
  ```

### Task 3: Integrar o ledger ao avanço de turno

**Files:**
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**
- Consumes: `SecondaryEffectScheduleState`, `SecondaryEffectSchedule`, `enqueueSecondaryEffectSchedules`, `consumeSecondaryEffectSchedules`.
- Produces: opções `secondaryEffectSchedule` e `secondaryEffectSchedules`, resultado `secondaryEffectSchedule`.

- [x] **Step 1: Write the failing test**

  Usar um schedule de Weaken com `initialTurnKey: "1:alice"` e `dueTurnKey: "2:alice"`. Verificar que a primeira transição de Alice não rola, que o estado mantém a entrada, que a transição até o próximo fim de turno de Alice rola uma vez e que reapresentar o estado consumido não rola novamente. Verificar que uma agenda de Bob não é consumida no turno de Alice.

- [x] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

  Expected: FAIL porque `advanceEncounterTurn` ainda não conhece o estado de schedule nem a chave de vencimento.

- [x] **Step 3: Write minimal implementation**

  Validar o estado/entradas antes da transição; enfileirar novas entradas, calcular a chave do turno que terminou e consumir coincidências exatas. Despachar `damage`, `affliction` e `weaken` para os executores existentes, encadeando apenas `nextSession`; retornar o estado pendente atualizado. Manter os caminhos legados sem misturá-los silenciosamente com a fila nova.

- [x] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

  Expected: PASS.

- [x] **Step 5: Commit**

  ```bash
  git add src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts
  git commit -m "feat(encounter): consume secondary effect schedules"
  git push origin release/general
  ```

### Task 4: Verificação e documentação

**Files:**
- Modify: `docs/superpowers/specs/2026-09-04-secondary-effect-schedule-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-secondary-effect-schedule.md`
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Secondary Effect Schedule.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**
- Consumes: commits funcionais das Tasks 1–3, gates e PDF primário.
- Produces: registro de regra, identidade, timing, não-acúmulo, validação e limites remanescentes.

- [x] **Step 1: Run integrated verification**

  Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check` nos arquivos da fatia, `npm run build` e `git diff --check`.

- [x] **Step 2: Update the implementation plan**

  Marcar Tasks 1–4 concluídas e registrar os commits publicados.

- [x] **Step 3: Update Obsidian**

  Criar a nota com `Fonte primária`, `Gap`, `Contrato`, `Não-acúmulo`, `TDD/Validação`, `Limitações` e `Links relacionados`; atualizar README, índice, mapa, gaps, backlog, tarefas e diário.

- [x] **Step 4: Commit and push documentation**

  ```bash
  git add docs/superpowers/plans/2026-09-04-secondary-effect-schedule.md docs/superpowers/specs/2026-09-04-secondary-effect-schedule-design.md
  git commit -m "docs(power-uses): document secondary effect schedule"
  git push origin release/general
  ```

## Self-review

- Cada regra do PDF possui uma operação e um teste correspondente.
- A identidade é determinística e não depende de timestamp ou random.
- O vencimento é exato e removível; a fila não se apresenta como persistência de banco.
- Campos antigos são preservados, permitindo migração incremental.
