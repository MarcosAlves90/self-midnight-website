# Recuperação de Affliction por Treatment + Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer a recuperação externa de terceiro grau de Affliction por Treatment respeitar `INT` ausente sem alterar recuperação por tempo ou Healing.

**Architecture:** O executor especializado continuará responsável por localizar o terceiro grau, calcular `CD 10 + rank` e remover as condições da fonte correta. O preflight de Absent Ability será delegado ao outcome discriminado de Skill apenas no ramo `treatment`; o ramo temporal continuará retornando resolução nula.

**Tech Stack:** TypeScript, Vitest, Next.js, Obsidian Markdown.

**Spec:** `docs/superpowers/specs/2026-09-07-affliction-recovery-treatment-absent-ability-design.md`

## Global Constraints

- Usar o PDF inglês como fonte primária: Cap. 3, p. 109; Cap. 4, p. 129; Cap. 6, p. 149.
- Preservar `CD 10 + rank`, a remoção por sucesso, a falha sem mutação e o tempo mínimo de um minuto.
- Não alterar `executePowerCureAfflictionRecovery`, que é a rota separada de Healing.
- Não modificar UI, journal, Firebase, persistência, autorização ou fichas completas de exemplo.
- Trabalhar em `release/general`; `origin/main` permanece intocada.
- Atualizar o Obsidian após a validação com regra, invariantes, testes, limites, backlog e hash publicado.

---

### Task 1: Provar o bloqueio de Treatment sem Intellect

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.test.ts`
- Create: nenhum arquivo de produção nesta tarefa

**Interfaces:**

- Consumes: `executeAfflictionThirdDegreeRecovery`, registro de participantes e condição de terceiro grau existentes.
- Produces: regressão observável que exige `automatic-failure` e preservação da Aflição.

- [ ] **Step 1: Write the failing test**

Criar uma fixture mínima com `hero-1` registrado com `absentAbilities: ["INT"]`, `villain-1` registrado normalmente e uma condição de terceiro grau da fonte `power:power-1:effect:aflicao`. Adicionar:

```ts
it("keeps third-degree affliction without rolling when Intellect is absent", () => {
  const session = sessionWithAbsentIntellectTreatmentParticipant();
  const before = structuredClone(session);
  const rollD20 = vi.fn(() => 20);

  const result = executeAfflictionThirdDegreeRecovery(
    session,
    thirdDegreeRecoveryRequest({
      recovery: {
        kind: "treatment",
        actorId: "hero-1",
        skills: [treatmentSkill],
        attributes: [treatmentAttribute],
      },
    }),
    rollD20,
  );

  expect(result.status).toBe("maintained");
  expect(result.resolution?.kind).toBe("automatic-failure");
  if (result.resolution?.kind === "automatic-failure") {
    expect(result.resolution.requiredAbilityId).toBe("INT");
  }
  expect(result.events).toEqual([]);
  expect(result.session).toBe(session);
  expect(session).toEqual(before);
  expect(rollD20).not.toHaveBeenCalled();
});
```

O teste deve verificar o `requiredAbilityId` quando o outcome for automático; o resultado dessa operação não possui um campo `bonus`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-saving-affliction.test.ts --reporter=dot`

Expected: o teste falha porque o caller legado resolve `20` e encerra a Aflição; a expectativa de `maintained` prova o bug.

### Task 2: Encaminhar o outcome no ramo Treatment

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-saving-affliction.ts`
- Test: `src/modules/power-uses/domain/execute-power-saving-affliction.test.ts`

**Interfaces:**

- Consumes: `resolveCharacterSkillCheckOutcome` com `session` e `participantId`.
- Produces: `AfflictionThirdDegreeRecoveryResult.resolution: CharacterSkillCheckOutcome | null`, com remoção somente no outcome `resolved` de sucesso.

- [ ] **Step 1: Write the minimal implementation**

Trocar o import do resolver legado pelo wrapper de outcome, adicionar `session` e `participantId: request.recovery.actorId`, adaptar o tipo público e retornar `maintained` quando o outcome for automático ou a resolução resolvida falhar.

- [ ] **Step 2: Run test to verify it passes**

Run: `npx vitest run src/modules/power-uses/domain/execute-power-saving-affliction.test.ts --reporter=dot`

Expected: todos os testes do arquivo passam, incluindo tempo, sucesso, falha, validações e o novo caso de `INT` ausente.

### Task 3: Validar integração e publicar documentação

**Files:**

- Create: `docs/superpowers/specs/2026-09-07-affliction-recovery-treatment-absent-ability-design.md`
- Create: `docs/superpowers/plans/2026-09-07-affliction-recovery-treatment-absent-ability.md`
- Update: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Affliction Recovery Treatment Absent Ability.md`
- Update: Obsidian README, índice, mapa, backlog e tarefas

**Interfaces:**

- Consumes: foco e suíte dos módulos `power-uses`/`skill-resolution`, PDF inglês e notas canônicas do Obsidian.
- Produces: evidência de regra, cobertura, limites, próxima fatia e commit em `origin/release/general`.

- [ ] **Step 1: Run related tests**

Run: `npx vitest run src/modules/power-uses src/modules/skill-resolution --reporter=dot`

Expected: todos os testes relacionados verdes.

- [ ] **Step 2: Run project gates**

Run: `npm test -- --reporter=dot`, `npm run type`, `npm run lint`, `npm run build`, `npx prettier --check src/modules/power-uses/domain/execute-power-saving-affliction.ts src/modules/power-uses/domain/execute-power-saving-affliction.test.ts docs/superpowers/specs/2026-09-07-affliction-recovery-treatment-absent-ability-design.md docs/superpowers/plans/2026-09-07-affliction-recovery-treatment-absent-ability.md`, and `git -c core.whitespace=cr-at-eol diff --check`.

Expected: tests, typecheck and build exitam 0; lint mantém somente os avisos históricos conhecidos; Prettier e diff check não reportam problemas.

- [ ] **Step 3: Review and update Obsidian**

Registrar Cap. 3 p. 109, Cap. 4 p. 129 e Cap. 6 p. 149, o bug anterior, o contrato automático, invariantes, foco/suíte, limites e a observação de que a fixture não é ficha de exemplo. Atualizar a métrica documental de `425/3.202` para `426/3.203` apenas se a contagem permanecer confirmada.

- [ ] **Step 4: Commit and publish**

```bash
git add src/modules/power-uses/domain/execute-power-saving-affliction.ts src/modules/power-uses/domain/execute-power-saving-affliction.test.ts docs/superpowers/specs/2026-09-07-affliction-recovery-treatment-absent-ability-design.md docs/superpowers/plans/2026-09-07-affliction-recovery-treatment-absent-ability.md
git commit -m "fix: honor absent intellect in affliction recovery"
git push origin release/general
```

Expected: `origin/release/general` aponta para o novo commit e `origin/main` continua em `3a1390c`.
