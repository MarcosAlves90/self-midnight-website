# Multiattack + Weaken + Secondary Effect Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compor `Secondary Effect` com `Multiattack + Weaken` e executar as resistências no fim do turno do atacante.

**Architecture:** O executor secundário será uma borda sem ataque que reutiliza `resolvePowerWeakenAfterHit`, mantendo toda a matemática de resistência e perda em um único núcleo. A composição multi-alvo produzirá uma fila explícita por hit, e `advanceEncounterTurn` consumirá somente a fila do participante cujo turno terminou.

**Tech Stack:** TypeScript, Vitest, domínio funcional imutável, npm scripts do projeto.

**Spec:** `docs/superpowers/specs/2026-09-04-multiattack-weaken-secondary-effect-design.md`

## Global Constraints

- Usar a regra do PDF em inglês: Multiattack faz uma jogada por alvo; Secondary Effect repete o efeito instantâneo no round seguinte com resistência normal e sem novo ataque; Weaken usa `10 + rank` e perda limitada ao rank.
- Não adicionar dependências, persistência implícita ou integração de UI nesta fatia.
- Não consumir ação nem alterar iniciativa ao executar uma resistência secundária.
- Rejeitar entradas inválidas antes de qualquer rolagem.
- Preservar `origin/main`; publicar somente em `origin/release/general`.
- Usar Conventional Commits em inglês e publicar um commit funcional seguido de um commit de documentação.

---

### Task 1: Criar o executor de resistência secundária de Weaken

**Files:**
- Create: `src/modules/power-uses/domain/execute-secondary-power-attack-weaken.ts`
- Create: `src/modules/power-uses/domain/execute-secondary-power-attack-weaken.test.ts`
- Modify: `src/modules/power-uses/index.ts`

**Interfaces:**
- Consumes: `PowerAttackWithWeakenRequest`, `PowerWeakenAttackContext`, `resolvePowerWeakenAfterHit`, `validatePowerAttackWithWeakenRequest`, `getPowerEffectProfile`, `hasPowerModifier`.
- Produces: `SecondaryWeakenRequest` e `SecondaryPowerAttackWithWeakenResult`, exportados pelo barrel público.

- [ ] **Step 1: Write the failing test**

  Criar uma fixture com `enfraquecer`, `efeito-secundario`, rank 5 e uma característica `forca` no alvo. O teste deve chamar `executeSecondaryPowerAttackWithWeaken` com roller retornando `1`, verificar resistência falha, perda de 5 pontos no máximo permitido, uma atualização de `weakenedTraits` e uma única chamada ao roller. Adicionar teste que remove o modificador e espera `requires efeito-secundario`, com zero chamadas.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-secondary-power-attack-weaken.test.ts`

  Expected: FAIL porque o módulo e a função ainda não existem.

- [ ] **Step 3: Write minimal implementation**

  Definir `SecondaryWeakenRequest` como `PowerAttackWithWeakenRequest & { initialTurnKey: string }`. Validar objeto, campos próprios, chave não vazia, actor/target/effect, e `hasPowerModifier(power, effectId, "efeito-secundario")`. Depois validar a requisição comum, criar o contexto com `getPowerEffectProfile` e delegar:

  ```ts
  const resolution = resolvePowerWeakenAfterHit({
    attack: { powerId, effectId, effect, request: request.use },
    request,
    session,
    resistanceDifficultyBonus: 0,
    rollD20,
  });
  ```

  Retornar apenas a resolução e a requisição, sem criar ataque ou ação. Exportar função e tipos no barrel.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-secondary-power-attack-weaken.test.ts`

  Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses/domain/execute-secondary-power-attack-weaken.ts src/modules/power-uses/domain/execute-secondary-power-attack-weaken.test.ts src/modules/power-uses/index.ts
  git commit -m "feat(weaken): add secondary effect resistance"
  git push origin release/general
  ```

### Task 2: Compor Secondary Effect nos alvos atingidos por Multiattack + Weaken

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

**Interfaces:**
- Consumes: `SecondaryWeakenRequest` e `hasPowerModifier`.
- Produces: `secondaryEffect` opcional em cada resultado de hit e `secondaryWeakens` agregado no resultado.

- [ ] **Step 1: Write the failing test**

  Adicionar um poder de fixture com `Multiattack` e `efeito-secundario`. Com roller determinístico que acerte o primeiro alvo, erre o segundo e acerte o terceiro, verificar três ataques independentes, um único item em `secondaryWeakens`, `initialTurnKey` igual a `1:hero-1`, `traitId` e alvo do hit. Adicionar um caso com dois hits e verificar dois agendamentos na ordem dos alvos.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

  Expected: FAIL porque o ledger atual rejeita o mesmo identificador lógico de Weaken em alvos diferentes antes de `secondaryWeakens` ser produzido.

- [ ] **Step 3: Write minimal implementation**

  Remover a rejeição de unicidade global de `weakenedTrait.id` em `applySessionEvent`: como o ledger fica dentro de `participantId`, a mesma origem pode existir em participantes distintos e continuar sendo única dentro de cada participante. Manter a atualização por id dentro do participante. Depois, detectar `efeito-secundario` no efeito usado. Após cada hit, construir `SecondaryWeakenRequest` a partir do mesmo poder, actor, target, regra, modificadores da jogada, trait e resistência do alvo; definir `initialTurnKey` com round e actor. Acrescentar o item ao resultado do alvo e ao agregado. Em miss, manter `secondaryEffect` ausente e não adicionar fila. Não alterar o fluxo já existente de `resolvePowerWeakenAfterHit`.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts`

  Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts
  git commit -m "feat(weaken): compose multiattack secondary effect"
  git push origin release/general
  ```

### Task 3: Consumir a fila no avanço do turno

**Files:**
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`
- Modify: `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

**Interfaces:**
- Consumes: `SecondaryWeakenRequest`, `executeSecondaryPowerAttackWithWeaken`.
- Produces: opções `secondaryWeakenResistances` e `rollSecondaryWeaken`, e resultado `secondaryWeakenResistances`.

- [ ] **Step 1: Write the failing test**

  Criar um poder de Enfraquecer com `efeito-secundario`, uma requisição cujo actor é o participante cujo turno termina e uma sessão com o alvo. Chamar `advanceEncounterTurn` com roller retornando falha, verificar um resultado secundário, a perda aplicada ao alvo, uma chamada ao roller e igualdade dos orçamentos de ação antes/depois. Também verificar que uma fila indexada por outro ator não é executada nessa transição.

- [ ] **Step 2: Run test to verify it fails**

  Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

  Expected: FAIL porque a opção e o resultado ainda não existem.

- [ ] **Step 3: Write minimal implementation**

  Importar o executor e seus tipos. Adicionar ao contrato de opções:

  ```ts
  secondaryWeakenResistances?: Readonly<
    Record<string, readonly SecondaryWeakenRequest[]>
  >;
  rollSecondaryWeaken?: (request: SecondaryWeakenRequest) => number;
  ```

  Validar que o schedule é objeto, cada lista é array, participante existe no encounter e session, actor da requisição coincide com a chave e `initialTurnKey` não é vazio. Após os schedules secundários já existentes, quando `endingParticipantId` não for nulo, executar as requisições correspondentes, encadear `nextSession` e retornar os resultados.

- [ ] **Step 4: Run test to verify it passes**

  Run: `npm test -- --run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

  Expected: PASS.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/encounter-session-state/domain/advance-encounter-turn.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts
  git commit -m "feat(encounter): schedule secondary weaken"
  git push origin release/general
  ```

### Task 4: Verificação integrada e documentação

**Files:**
- Modify: `docs/superpowers/specs/2026-09-04-multiattack-weaken-secondary-effect-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-multiattack-weaken-secondary-effect.md`
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Multiattack Weaken Secondary Effect.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**
- Consumes: commits funcionais das Tasks 1–3, resultados dos gates e a fonte primária conferida.
- Produces: documentação rastreável entre regra, evidência do código, cobertura de teste, limites e backlog.

- [ ] **Step 1: Run focused and full verification**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-secondary-power-attack-weaken.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack-weaken.test.ts src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`; depois `npm test -- --run`, `npm run type`, `npm run lint`, `npm run build` e `git diff --check`.

- [ ] **Step 2: Update the implementation plan**

  Marcar as Tasks 1–4 concluídas, registrar os commits publicados e preservar como pendentes a não-acumulação e a persistência automática da fila.

- [ ] **Step 3: Update the Obsidian research note**

  Criar a nota com seções `Fonte primária`, `Regra`, `Gap`, `Implementação`, `Evidência de testes`, `Limitações`, `Próximas fatias` e `Links relacionados`. Referenciar o PDF por capítulo/página, os arquivos do domínio e as notas existentes com wikilinks.

- [ ] **Step 4: Synchronize indexes and backlog**

  Acrescentar a nota nos índices, marcar o item de composição como concluído e manter explícitos os limites de fila e non-stacking.

- [ ] **Step 5: Commit and push documentation**

  ```bash
  git add docs/superpowers/specs/2026-09-04-multiattack-weaken-secondary-effect-design.md docs/superpowers/plans/2026-09-04-multiattack-weaken-secondary-effect.md
  git commit -m "docs(weaken): close secondary effect ledger"
  git push origin release/general
  ```

## Self-review

- A regra de cada requisito aparece na spec e é exercitada por executor, composição e scheduler.
- Não há dependência ou persistência nova; o rank continua derivado do perfil do poder.
- Os nomes de tipos e propriedades são consistentes entre as Tasks 1–3.
- A documentação final mantém o gap de non-stacking como limitação, em vez de afirmar cobertura inexistente.
