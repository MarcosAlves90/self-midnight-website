# Esforço Extra em perícia oposta: Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o caller de perícia oposta de Esforço Extra aplicar o preflight de `Absent Ability` aos dois lados, sem alterar a composição do bônus ou a regra de desempate.

**Architecture:** `executeExtraEffortOpposedSkill` continua delegando o evento e o modificador a `executeExtraEffortBonus`. Depois disso, injeta a sessão resultante nos dois lados e chama `resolveOpposedCharacterSkillCheckOutcome`, que já centraliza falhas automáticas e o vencedor derivado. `Teamwork` permanece separado por possuir agregação de graus.

**Tech Stack:** TypeScript, Vitest, resolvers funcionais de domínio, sessão imutável, PDF inglês e documentação Markdown compatível com Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-07-extra-effort-opposed-skill-absent-ability-design.md`

## Global Constraints

- Consultar e citar o PDF inglês nos Capítulos 1, pp. 14 e 19, e Capítulo 3, p. 109.
- Aplicar TDD: observar RED antes do código de produção e corrigir apenas o contrato necessário.
- Aplicar o bônus somente ao lado escolhido e encaminhar a sessão a ambos os lados sem mutar a request.
- Alterar somente o caller de perícia oposta, tipos afetados, testes e documentação desta fatia.
- Não incluir Teamwork, ficha completa de exemplo, UI, journal, persistência ou Firebase.
- Publicar somente em `origin/release/general`; `origin/main` permanece intocada.

---

### Task 1: Provar as falhas automáticas nos dois lados

**Files:**

- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts`

**Interfaces:**

- Consumes: request existente com `AGI` no lado `first` e `PRO` no lado `second`.
- Produces: testes que exigem o outcome discriminado sem rolagem e preservam o consumo do benefício.

- [ ] **Step 1: Write the failing tests**

Adicionar helpers que registrem `hero-1` com `AGI` ausente e `villain-1` com
`PRO` ausente. Criar três casos para ausência no lado selecionado, ausência no
lado adversário e ausência nos dois lados. Cada caso deve:

```ts
const roller = vi.fn(() => 20);
const result = executeExtraEffortOpposedSkill(session, request, roller);
expect(result.resolution.kind).toBe("automatic-failure");
expect(result.resolution.winner).toBe("second"); // first absent
expect(roller).not.toHaveBeenCalled();
expect(result.session.participants["hero-1"].extraEffort.pendingFatigue).toBe(
  1,
);
```

O caso adversário deve esperar `winner: "first"`; o caso com ambos ausentes
deve esperar `winner: "none"`. Todos devem verificar a sessão de entrada
inalterada. O segundo caso prova que o caller passa contexto também ao lado
que não recebeu o bônus.

- [ ] **Step 2: Run the tests to verify they fail**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts --reporter=dot
```

Expected: os novos casos falham porque `resolution.kind` é indefinido e o
caller atual chama o resolver legado sem sessão.

### Task 2: Integrar o outcome no executor

**Files:**

- Modify: `src/modules/extra-effort-uses/domain/types.ts:131-143`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.ts:1-100`
- Test: `src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts`

**Interfaces:**

- Consumes: `executeExtraEffortBonus`, `resolveOpposedCharacterSkillCheckOutcome` e `CharacterOpposedSkillCheckOutcome`.
- Produces: `ExtraEffortOpposedSkillResult.resolution: CharacterOpposedSkillCheckOutcome`.

- [ ] **Step 1: Change the public result type**

Em `domain/types.ts`, substituir `CharacterOpposedSkillCheckResolution` por
`CharacterOpposedSkillCheckOutcome` no resultado do executor.

- [ ] **Step 2: Build the post-consumption opposed request**

Depois de obter `bonus`, manter o modifier somente no lado escolhido e injetar
`session: bonus.session` nos dois lados:

```ts
const selectedWithBonus = {
  ...request.opposed[request.side],
  modifiers: [
    ...(request.opposed[request.side].modifiers ?? []),
    bonus.modifier,
  ],
  session: bonus.session,
};
const opposed = {
  first:
    request.side === "first"
      ? selectedWithBonus
      : { ...request.opposed.first, session: bonus.session },
  second:
    request.side === "second"
      ? selectedWithBonus
      : { ...request.opposed.second, session: bonus.session },
};
const resolution = resolveOpposedCharacterSkillCheckOutcome(opposed, rollD20);
```

Retornar `request`, `bonus`, `resolution` e `session: bonus.session`. O
resolver usa o `actorId` de cada lado para consultar a sessão e não deve
receber regra local duplicada.

- [ ] **Step 3: Narrow the nominal test**

No teste do caminho elegível, exigir `resolution.kind === "resolved"` antes de
acessar `result.first`, `result.second` e `winner`; manter a asserção de que o
bônus aparece somente no lado selecionado.

- [ ] **Step 4: Run focused tests**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts --reporter=dot
```

Expected: todos os casos nominais, de validação, custo e ausência passam.

### Task 3: Atualizar o contrato público do barrel

**Files:**

- Modify: `src/modules/extra-effort-uses/index.test.ts:244-325`

**Interfaces:**

- Consumes: o outcome discriminado retornado por `executeExtraEffortOpposedSkill`.
- Produces: regressão da exportação pública com narrowing explícito.

- [ ] **Step 1: Narrow the barrel assertion**

No caso de composição de perícia oposta do barrel, estreitar para
`resolution.kind === "resolved"` e acessar `resolution.result.first` e
`resolution.result.second`. Não adicionar regra de domínio ao teste do barrel.

- [ ] **Step 2: Run focused public API tests**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts src/modules/extra-effort-uses/index.test.ts --reporter=dot
```

Expected: os casos públicos passam e a API continua exportada.

### Task 4: Gates, Obsidian e commit

**Files:**

- Review: `src/modules/skill-resolution/domain/resolve-opposed-character-skill.ts`
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Extra Effort Opposed Skill Absent Ability.md`
- Modify: README, índice, mapa de cobertura, backlog, tarefas e notas de Absent Ability/Extra Effort no Obsidian.

**Interfaces:**

- Consumes: spec, PDF, testes e hash do commit.
- Produces: documentação canônica com métrica `428/3.205` (`13,36%`) e próximo passo Teamwork.

- [ ] **Step 1: Run related tests and project gates**

Run:

```bash
npx vitest run src/modules/extra-effort-uses src/modules/skill-resolution --reporter=dot
npm test -- --reporter=dot
npm run type
npm run lint
npm run build
npx prettier --check src/modules/extra-effort-uses/domain/types.ts src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.ts src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts src/modules/extra-effort-uses/index.test.ts docs/superpowers/specs/2026-09-07-extra-effort-opposed-skill-absent-ability-design.md docs/superpowers/plans/2026-09-07-extra-effort-opposed-skill-absent-ability.md
git -c core.whitespace=cr-at-eol diff --check
```

Expected: nenhum erro; lint pode manter somente os quatro avisos históricos.

- [ ] **Step 2: Write the canonical Obsidian note**

Registrar páginas do PDF, gap, inferência de vencedor, consumo do bônus,
preflight dos dois lados, RED/GREEN, gates, limites e links. Declarar que as
fixtures são mínimas e que Teamwork permanece separado.

- [ ] **Step 3: Review and commit**

Revisar `git diff --stat`, diff de código e `git diff --check`; criar um único
commit:

```bash
git add src/modules/extra-effort-uses/domain/types.ts src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.ts src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.test.ts src/modules/extra-effort-uses/index.test.ts docs/superpowers/specs/2026-09-07-extra-effort-opposed-skill-absent-ability-design.md docs/superpowers/plans/2026-09-07-extra-effort-opposed-skill-absent-ability.md
git commit -m "fix: honor absent abilities in opposed extra effort"
```

- [ ] **Step 4: Present before publishing**

Apresentar o hash, evidência e limites antes do push; depois publicar somente
em `origin/release/general` e confirmar que `origin/main` não mudou.
