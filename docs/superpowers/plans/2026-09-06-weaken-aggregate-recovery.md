# Weaken Aggregate Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recuperar no máximo um ponto por traço normalizado a cada turno do alvo, mesmo quando o ledger contém várias fontes de `Weaken` para esse traço.

**Architecture:** Manter a regra como uma transformação pura dentro do runtime de sessão. A transformação reutilizará a canonização já usada por `getWeakenedTraitPoints`, agrupará o orçamento de recuperação por traço e aplicará o ponto à primeira entrada não progressiva elegível, preservando o formato do ledger e a compatibilidade das sessões existentes.

**Tech Stack:** TypeScript, Vitest, npm scripts, Markdown/Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-06-weaken-aggregate-recovery-design.md`

## Global Constraints

- Use o PDF em inglês fornecido pelo usuário como fonte primária para regras de `Weaken`.
- Não usar `WeakenedTrait.maximum` como rank-base do participante.
- Preservar a imutabilidade do estado de sessão e o formato de entradas legadas.
- Não modificar objetos, `Absent Ability`, persistência, replay, UI ou efeitos não-`Weaken` nesta fatia.
- Cada tarefa deve seguir RED → GREEN → REFACTOR e terminar com verificação objetiva.

---

### Task 1: Limitar a recuperação agregada do ledger

**Files:**

- Modify: `src/modules/session-state/domain/weakened-trait.test.ts`
- Modify: `src/modules/session-state/domain/session-state.ts:773-784`

**Interfaces:**

- Consumes: `getAbilityIdFromTraitId`, `normalizeDescriptor`, `WeakenedTrait`, `advanceSessionTurnDurations`.
- Produces: comportamento interno de `advanceSessionTurnDurations` que reduz uma única entrada elegível por traço normalizado em cada turno do alvo.

- [ ] **Step 1: Write the failing tests**

Adicionar em `weakened-trait.test.ts` a importação de `getWeakenedTraitPoints` e os testes abaixo, mantendo as fixtures literais:

```ts
it("recovers one aggregate point when multiple sources weaken one trait", () => {
  let state = createSessionState();
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: { ...weakenedTrait, id: "weak-1", points: 2 },
  }).state;
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: { ...weakenedTrait, id: "weak-2", points: 3 },
  }).state;

  const result = advanceSessionTurnDurations(state, "hero-1");

  expect(getWeakenedTraitPoints(result, "hero-1", "forca")).toBe(4);
  expect(result.participants["hero-1"].weakenedTraits).toEqual([
    { ...weakenedTrait, id: "weak-1", points: 1 },
    { ...weakenedTrait, id: "weak-2", points: 3 },
  ]);
});

it("shares the recovery budget across localized and acronym ability aliases", () => {
  let state = createSessionState();
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      ...weakenedTrait,
      id: "weak-forca",
      traitId: "forca",
      points: 2,
    },
  }).state;
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      ...weakenedTrait,
      id: "weak-strength",
      traitId: "FOR",
      points: 2,
    },
  }).state;

  const result = advanceSessionTurnDurations(state, "hero-1");

  expect(getWeakenedTraitPoints(result, "hero-1", "FOR")).toBe(3);
});

it("recovers one point independently for each distinct weakened trait", () => {
  let state = createSessionState();
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      ...weakenedTrait,
      id: "weak-forca",
      traitId: "forca",
      points: 2,
    },
  }).state;
  state = applySessionEvent(state, {
    type: "apply-weakened-trait",
    weakenedTrait: {
      ...weakenedTrait,
      id: "weak-agilidade",
      traitId: "agilidade",
      points: 2,
    },
  }).state;

  const result = advanceSessionTurnDurations(state, "hero-1");

  expect(getWeakenedTraitPoints(result, "hero-1", "forca")).toBe(1);
  expect(getWeakenedTraitPoints(result, "hero-1", "agilidade")).toBe(1);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run src/modules/session-state/domain/weakened-trait.test.ts`

Expected: the first two new tests fail because the current `flatMap` decrements every source entry; the third test passes and existing tests remain green.

- [ ] **Step 3: Write the minimal implementation**

Substituir a implementação de `recoverWeakenedTraitList` por uma transformação com conjunto de traços já recuperados:

```ts
function recoverWeakenedTraitList(
  weakenedTraits: readonly WeakenedTrait[],
  endedParticipantId: string,
): WeakenedTrait[] {
  const recoveredTraitIds = new Set<string>();

  return weakenedTraits.flatMap((weakenedTrait) => {
    const cloned = cloneWeakenedTrait(weakenedTrait);
    if (cloned.participantId !== endedParticipantId) return [cloned];
    if (cloned.progressive) return [cloned];

    const normalizedTraitId =
      getAbilityIdFromTraitId(cloned.traitId) ??
      normalizeDescriptor(cloned.traitId);
    if (recoveredTraitIds.has(normalizedTraitId)) return [cloned];

    recoveredTraitIds.add(normalizedTraitId);
    if (cloned.points <= 1) return [];
    return [{ ...cloned, points: cloned.points - 1 }];
  });
}
```

- [ ] **Step 4: Run focused tests to verify they pass**

Run: `npm test -- --run src/modules/session-state/domain/weakened-trait.test.ts src/modules/session-state/domain/ability-rank-snapshot.test.ts`

Expected: all tests pass, incluindo a projeção que deixa de ser debilitada após a primeira recuperação agregada.

- [ ] **Step 5: Refactor only after green**

Revisar o helper contra a especificação: não marcar entradas progressivas como recuperadas, usar a mesma canonização da projeção e manter a ordem estável. Não extrair uma abstração nova se o helper continuar coeso e privado.

- [ ] **Step 6: Run regression and static checks**

Run: `npm test -- --run`

Expected: suíte completa sem falhas.

Run: `npm run type`

Expected: exit code 0.

Run: `npm run lint`

Expected: exit code 0; avisos legados devem ser reportados separadamente.

Run: `npx prettier --check src/modules/session-state/domain/session-state.ts src/modules/session-state/domain/weakened-trait.test.ts docs/superpowers/specs/2026-09-06-weaken-aggregate-recovery-design.md docs/superpowers/plans/2026-09-06-weaken-aggregate-recovery.md`

Expected: todos os arquivos formatados.

Run: `git diff --check`

Expected: nenhuma ocorrência.

### Task 2: Atualizar o conhecimento operacional

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Ability Rank Snapshot.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Afeta Objetos em Weaken.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: resultado dos testes da Task 1, commit publicado e regra do PDF.
- Produces: notas Obsidian com regra, evidência, decisão, limites, links e próximo slice coerentes.

- [ ] **Step 1: Registrar a nota de pesquisa**

Adicionar uma seção `Recuperação agregada` em `_Pesquisa - Ability Rank Snapshot.md` com a referência ao spec/plan, a regra das pp. 186–187, a distinção entre fato e interpretação e a evidência de teste.

- [ ] **Step 2: Atualizar índice, mapas, gaps, backlog e nota de objetos**

Marcar a recuperação agregada como implementada, manter `Toughness` de objetos como investigação separada, registrar que o PDF não autoriza congelar todos os traits de objetos e preservar links Obsidian válidos.

- [ ] **Step 3: Atualizar tarefas e diário**

Registrar data, commit, comandos de validação, contagens observadas e o próximo item de investigação sem inventar cobertura não executada.

- [ ] **Step 4: Validate Obsidian references**

Run: `rg -n "Weaken Aggregate Recovery|recuperação agregada|weaken-aggregate-recovery|Toughness" "/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]"`

Expected: a nota, o handoff, os mapas e o backlog apontam para a mesma decisão e não mantêm o slice como pendente.

- [ ] **Step 5: Commit and publish**

```bash
git add src/modules/session-state/domain/session-state.ts src/modules/session-state/domain/weakened-trait.test.ts docs/superpowers/specs/2026-09-06-weaken-aggregate-recovery-design.md docs/superpowers/plans/2026-09-06-weaken-aggregate-recovery.md
git commit -m "fix(session): aggregate weaken recovery"
git push origin release/general
```

Expected: `release/general` e `origin/release/general` apontam para o novo commit; `origin/main` permanece inalterada.
