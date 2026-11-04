# Treatment de Doença/Veneno + Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o caller de Treatment contra doença/veneno respeitar a falha automática de `INT` ausente sem alterar o contrato de bônus existente.

**Architecture:** O executor de consequência continuará dono da validação de descritores, do cálculo `+2`/`+5` e da aplicação do modificador temporário. O preflight de habilidade será delegado ao wrapper discriminado de Skill, recebendo a sessão e o participante; somente outcomes resolvidos poderão produzir o bônus.

**Tech Stack:** TypeScript, Vitest, Vitest coverage existente, Next.js, Obsidian Markdown.

**Spec:** `docs/superpowers/specs/2026-09-07-treatment-disease-poison-absent-ability-design.md`

## Global Constraints

- Usar o PDF inglês como fonte primária: Cap. 3, p. 109; Cap. 4, p. 129.
- Preservar auto-Tratamento elegível com exatamente `-5` e o cálculo existente de `+2`/`+5`.
- Não modificar o resolver matemático genérico, UI, journal, Firebase, persistência ou fichas completas de exemplo.
- Trabalhar em `release/general`; `origin/main` permanece intocada.
- Atualizar o Obsidian após a validação com regra, invariantes, testes, limites, backlog e hash publicado.

---

### Task 1: Provar a falha automática no caller de Treatment

**Files:**

- Modify: `src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts`
- Create: nenhum arquivo de produção nesta tarefa

**Interfaces:**

- Consumes: `executeTreatmentDiseasePoison`, `SessionState`, registro de participante e `apply-condition` existentes.
- Produces: uma regressão observável que exige `automatic-failure` quando `INT` está ausente.

- [ ] **Step 1: Write the failing test**

Adicionar uma fixture mínima com `hero-1` registrado com `absentAbilities: ["INT"]` e `hero-2` registrado normalmente. Adicionar:

```ts
it("returns automatic failure without rolling when Intellect is absent", () => {
  const session = sessionWithAbsentIntellect();
  const before = structuredClone(session);
  const rollD20 = vi.fn(() => 20);

  const result = executeTreatmentDiseasePoison(session, baseRequest, rollD20);

  expect(result.resolution.kind).toBe("automatic-failure");
  if (result.resolution.kind === "automatic-failure") {
    expect(result.resolution.requiredAbilityId).toBe("INT");
  }
  expect(result.bonus).toBe(0);
  expect(result.events).toEqual([]);
  expect(result.session).toEqual(session);
  expect(session).toEqual(before);
  expect(rollD20).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts --reporter=dot`

Expected: the new test fails because the legacy caller rolls `20` and applies a bonus instead of returning `automatic-failure`.

### Task 2: Encaminhar o outcome discriminado

**Files:**

- Modify: `src/modules/combat-consequences/domain/execute-treatment-disease-poison.ts`
- Test: `src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts`

**Interfaces:**

- Consumes: `resolveCharacterSkillCheckOutcome` with `session` e `participantId`.
- Produces: `TreatmentDiseasePoisonResult.resolution: CharacterSkillCheckOutcome`, com bônus aplicado somente ao outcome `resolved` de sucesso.

- [ ] **Step 1: Write the minimal implementation**

Trocar o import do resolver legado pelo wrapper de outcome, enviar `session` e `participantId: request.actorId`, e retornar `bonus: 0`/`events: []` quando `resolution.kind === "automatic-failure"` ou quando o check resolvido falhar.

- [ ] **Step 2: Run test to verify it passes**

Run: `npx vitest run src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts --reporter=dot`

Expected: foco verde, incluindo `INT` ausente, `+2`, `+5`, falha, auto-Tratamento, descritores e imutabilidade.

### Task 3: Validar integração e publicar documentação

**Files:**

- Create: `docs/superpowers/specs/2026-09-07-treatment-disease-poison-absent-ability-design.md`
- Create: `docs/superpowers/plans/2026-09-07-treatment-disease-poison-absent-ability.md`
- Update: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Treatment Disease Poison Absent Ability.md`
- Update: Obsidian README, índice, mapa, backlog e tarefas

**Interfaces:**

- Consumes: foco e suíte dos módulos `combat-consequences`/`skill-resolution`, PDF inglês e notas canônicas do Obsidian.
- Produces: evidência de regra, cobertura, limites, próxima fatia e commit em `origin/release/general`.

- [ ] **Step 1: Run related tests**

Run: `npx vitest run src/modules/combat-consequences src/modules/skill-resolution --reporter=dot`

Expected: todos os testes relacionados verdes.

- [ ] **Step 2: Run project gates**

Run: `npm test -- --reporter=dot`, `npm run type`, `npm run lint`, `npm run build`, `npx prettier --check src/modules/combat-consequences/domain/execute-treatment-disease-poison.ts src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts docs/superpowers/specs/2026-09-07-treatment-disease-poison-absent-ability-design.md docs/superpowers/plans/2026-09-07-treatment-disease-poison-absent-ability.md`, and `git -c core.whitespace=cr-at-eol diff --check`.

Expected: tests, typecheck and build exitam 0; lint mantém somente os avisos históricos conhecidos; Prettier e diff check não reportam problemas.

- [ ] **Step 3: Review and update Obsidian**

Registrar no mínimo: Cap. 3 p. 109 e Cap. 4 p. 129, bug anterior, contrato automático, invariantes, foco/suíte, limites de doença/veneno e a observação de que a fixture não é ficha de exemplo. Atualizar a métrica documental de `424/3.201` para `425/3.202` apenas se a contagem permanecer confirmada.

- [ ] **Step 4: Commit and publish**

```bash
git add src/modules/combat-consequences/domain/execute-treatment-disease-poison.ts src/modules/combat-consequences/domain/execute-treatment-disease-poison.test.ts docs/superpowers/specs/2026-09-07-treatment-disease-poison-absent-ability-design.md docs/superpowers/plans/2026-09-07-treatment-disease-poison-absent-ability.md
git commit -m "fix: honor absent intellect in disease treatment"
git push origin release/general
```

Expected: `origin/release/general` aponta para o novo commit e `origin/main` continua em `3a1390c`.
