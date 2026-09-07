# Esforço Extra em perícias: Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Propagar o contexto de sessão aos callers de Skill e Skill Mastery de Esforço Extra para que habilidades ausentes produzam falha automática sem rolagem, preservando o consumo do benefício.

**Architecture:** Os executores continuam usando `executeExtraEffortBonus` como única fonte do evento e do modificador. Depois desse evento, cada caller usa o wrapper de outcome já existente, com `bonus.session` e o `participantId`, sem duplicar a regra de `Absent Ability`; os contratos públicos passam a expor a união discriminada do resolver.

**Tech Stack:** TypeScript, Vitest, módulos de domínio funcionais, estado imutável de sessão, PDF local em inglês como fonte normativa e documentação Markdown compatível com Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-07-extra-effort-skill-absent-ability-design.md`

## Global Constraints

- Consultar o PDF inglês antes de qualquer decisão de regra e citar Cap. 1 p. 19, Cap. 3 p. 109 e Cap. 5 p. 133 na documentação.
- Aplicar TDD: teste falhando observado antes de qualquer código de produção; corrigir o teste somente se o contrato estiver errado.
- Manter o consumo do evento de Esforço Extra e a request de entrada imutável.
- Alterar somente Skill, Skill Mastery, tipos afetados, testes e documentação desta fatia.
- Construct e qualquer outro personagem do livro podem aparecer somente como fixture mínima; não criar ficha completa de exemplo.
- Manter `origin/main` intocada e publicar somente em `origin/release/general` após validação e apresentação da fatia.

---

### Task 1: Provar a falha automática nos dois callers

**Files:**
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts`

**Interfaces:**
- Consumes: os requests existentes de Skill e Skill Mastery, com perícia ligada a `INT`.
- Produces: testes que exigem `automatic-failure` quando o participante registrado tem `absentAbilities: ["INT"]`.

- [ ] **Step 1: Write the failing tests**

Adicionar ao teste de Skill um helper que registre apenas `hero-1` com `INT`
ausente e um caso que use `vi.fn(() => 20)` como roller. O caso deve chamar
`executeExtraEffortSkill` e verificar `result.resolution.kind ===
"automatic-failure"`, `requiredAbilityId === "INT"`, roller sem chamadas,
`result.session.participants["hero-1"].extraEffort.pendingFatigue === 1` e
request/sessão de entrada sem mutação.

Adicionar ao teste de Skill Mastery o mesmo helper mínimo e um caso que use a
perícia já presente em `masteredSkillIds`. Verificar outcome automático,
`requiredAbilityId === "INT"`, ausência de `skill.check` resolvido e uso de
Esforço Extra consumido na sessão retornada.

- [ ] **Step 2: Run the tests to verify they fail for the missing context**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts --reporter=dot
```

Expected: os dois novos casos falham porque os executores atuais retornam o
resolver legado como resultado resolvido; não aceitar erro de importação ou
falha de tipagem como RED válido.

### Task 2: Propagar outcome no caller de Skill

**Files:**
- Modify: `src/modules/extra-effort-uses/domain/types.ts:101-116`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill.ts:1-75`
- Test: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts`

**Interfaces:**
- Consumes: `executeExtraEffortBonus`, `resolveCharacterSkillCheckOutcome` e `CharacterSkillCheckOutcome`.
- Produces: `ExtraEffortSkillResult.resolution: CharacterSkillCheckOutcome`.

- [ ] **Step 1: Change the type to the discriminated outcome**

Em `domain/types.ts`, substituir o import e o campo `resolution` de
`CharacterSkillCheckResolution` por `CharacterSkillCheckOutcome`, mantendo os
campos `request`, `bonus` e `session`.

- [ ] **Step 2: Implement the smallest caller change**

Em `execute-extra-effort-skill.ts`, trocar o resolver legado pelo wrapper de
outcome e construir a request sem mutar a original:

```ts
const resolution = resolveCharacterSkillCheckOutcome(
  {
    ...request.skill,
    modifiers: [...(request.skill.modifiers ?? []), bonus.modifier],
    session: bonus.session,
    participantId: request.participantId,
  },
  rollD20,
);
```

Retornar `resolution` e `session: bonus.session` como antes. Atualizar o teste
nominal para estreitar `resolution.kind === "resolved"` antes de acessar
`result.skill`, sem perder asserções de modifiers, total, fadiga e
imutabilidade.

- [ ] **Step 3: Run the focused tests**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts --reporter=dot
```

Expected: todos os casos do executor de Skill passam, incluindo o RED agora
convertido em GREEN.

### Task 3: Propagar outcome no caller de Skill Mastery

**Files:**
- Modify: `src/modules/extra-effort-uses/domain/types.ts:118-129`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.ts:1-88`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts`
- Modify: `src/modules/extra-effort-uses/index.test.ts:150-242`

**Interfaces:**
- Consumes: `executeExtraEffortBonus`, `resolveCharacterSkillMasteryCheckOutcome` e `CharacterSkillMasteryCheckOutcome`.
- Produces: `ExtraEffortSkillMasteryResult.resolution: CharacterSkillMasteryCheckOutcome`.

- [ ] **Step 1: Change the mastery result type**

Em `domain/types.ts`, substituir o resultado legado pelo outcome discriminado
de Skill Mastery.

- [ ] **Step 2: Pass the post-consumption session into the inner skill request**

Em `execute-extra-effort-skill-mastery.ts`, preservar a request externa e
adicionar ao objeto `request.skill.skill` o modifier do bônus, a sessão
`bonus.session` e `participantId: request.participantId`; chamar
`resolveCharacterSkillMasteryCheckOutcome`.

O objeto deve manter a validação de perícia dominada antes do preflight de
`Absent Ability`, que já é responsabilidade do wrapper.

- [ ] **Step 3: Update nominal and public-barrel assertions**

Nos testes nominais de mastery e no teste do barrel, estreitar a união para
`kind === "resolved"` antes de acessar `result.skill.check`; manter as
asserções de rotina `d20 = 10`, modifiers, total, fadiga e export público.

- [ ] **Step 4: Run the focused tests**

Run:

```bash
npx vitest run src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts src/modules/extra-effort-uses/index.test.ts --reporter=dot
```

Expected: todos passam e os dois casos de habilidade ausente não produzem
check resolvido.

### Task 4: Gates relacionados e revisão de contrato

**Files:**
- Review: `src/modules/extra-effort-uses/domain/execute-extra-effort-opposed-skill.ts`
- Review: `src/modules/extra-effort-uses/domain/execute-extra-effort-teamwork.ts`
- Review: `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- Review: `src/modules/skill-resolution/domain/resolve-character-skill-mastery.ts`

**Interfaces:**
- Consumes: o novo contrato público de outcome e a regra de fronteira registrada na spec.
- Produces: evidência de que callers oposto/Teamwork não foram alterados nesta fatia e permanecem backlog explícito.

- [ ] **Step 1: Run the related module suite**

Run:

```bash
npx vitest run src/modules/extra-effort-uses src/modules/skill-resolution --reporter=dot
```

Expected: nenhum teste relacionado falha; qualquer falha deve ser classificada
como contrato tipado afetado ou regressão real antes de prosseguir.

- [ ] **Step 2: Run project gates**

Run:

```bash
npm test -- --reporter=dot
npm run type
npm run lint
npm run build
npx prettier --check src/modules/extra-effort-uses/domain/types.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts src/modules/extra-effort-uses/index.test.ts docs/superpowers/specs/2026-09-07-extra-effort-skill-absent-ability-design.md docs/superpowers/plans/2026-09-07-extra-effort-skill-absent-ability.md
git -c core.whitespace=cr-at-eol diff --check
```

Expected: zero test/type/build errors; warnings de lint somente se forem os
quatro avisos históricos já registrados; Prettier e diff check sem mudanças.

### Task 5: Atualizar Obsidian, revisar diff e registrar a fatia

**Files:**
- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Extra Effort Skill Absent Ability.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

**Interfaces:**
- Consumes: spec, PDF, foco/related/full gates e hash do commit.
- Produces: nota com oito ou menos H2, links Obsidian coerentes, métrica
  documental `427/3.204` (`13,33%`) e próximo caller explícito.

- [ ] **Step 1: Write the canonical note**

Registrar fonte e páginas, gap, decisão de consumo, contrato dos dois callers,
teste RED/GREEN, validação, limites e links. Registrar explicitamente que o
participante mínimo é fixture de regra, não ficha completa.

- [ ] **Step 2: Update central indexes**

Adicionar a nota ao README e registrar a fatia concluída nos quatro documentos
canônicos, mantendo `origin/main` em `3a1390c` e apontando a próxima fatia para
opposed Skill/Teamwork ou outro caller definido após nova leitura do PDF.

- [ ] **Step 3: Review and commit**

Run:

```bash
git status --short
git diff --stat
git diff -- src/modules/extra-effort-uses/domain/types.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.ts
git -c core.whitespace=cr-at-eol diff --check
```

Depois de revisar a evidência, criar um commit único:

```bash
git add src/modules/extra-effort-uses/domain/types.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.ts src/modules/extra-effort-uses/domain/execute-extra-effort-skill-mastery.test.ts src/modules/extra-effort-uses/index.test.ts docs/superpowers/specs/2026-09-07-extra-effort-skill-absent-ability-design.md docs/superpowers/plans/2026-09-07-extra-effort-skill-absent-ability.md
git commit -m "fix: honor absent abilities in extra effort skills"
```

- [ ] **Step 4: Present before publishing**

Informar a fatia, regra do PDF, comportamento, testes e hash do commit. Só
após a apresentação e aprovação publicar em `origin/release/general`; depois
atualizar o Obsidian com o hash remoto e verificar que `origin/main` continua
intocada.
