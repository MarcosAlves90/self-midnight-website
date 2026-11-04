# Character Skill Mastery Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Expor outcome de falha automática para Skill Mastery de personagem sem quebrar a exigência de perícia dominada ou o resolver legado.

**Architecture:** O wrapper valida e projeta o request, reutiliza a validação central do resolver de Skill Mastery e consulta o preflight comum de Absent Ability antes de executar a rotina. O resultado é uma união discriminada com request de mastery no caminho automático.

**Tech Stack:** TypeScript, Vitest, módulos de domínio existentes em `src/modules/skill-resolution`.

**Spec:** `docs/superpowers/specs/2026-09-07-character-skill-mastery-absent-ability-design.md`

## Global Constraints

- Usar o PDF inglês, Cap. 5 p. 133 e Cap. 3 p. 109, como fonte normativa.
- Validar `masteredSkillIds` antes de retornar falha automática.
- Não fabricar `ResolutionResult` ou d20 no caminho automático.
- Preservar `resolveCharacterSkillMasteryCheck` e o d20 10 do caminho elegível.
- Manter teamwork, opposed/comparative, salvamentos, ataques, UI e Firebase fora desta fatia.

---

### Task 1: Outcome e integração do domínio

**Files:**
- Modify: `src/modules/skill-resolution/domain/types.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-skill.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-character-skill-mastery.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-skill-mastery.test.ts`

**Interfaces:**
- Consumes: `buildCharacterSkillCheckRequest`, `validateSkillMasteryRequest` e `getCharacterSkillCheckAutomaticFailureDetails`.
- Produces: `CharacterSkillMasteryCheckOutcome` e `resolveCharacterSkillMasteryCheckOutcome`.

- [x] **Step 1: Escrever testes RED**

Adicionar uma sessão com `INT` ausente e `INVESTIGACAO` dominada; verificar
`automatic-failure`, `mode: "skill-mastery"`, `requiredAbilityId: "INT"`,
ausência de `result`/`check` e imutabilidade. Adicionar caminho disponível com
d20 10 e caso não dominado + ausência que preserva o erro de domínio.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/skill-resolution/domain/resolve-character-skill-mastery.test.ts --no-file-parallelism
```

Esperado: falha de import do novo wrapper.

- [x] **Step 3: Implementar o mínimo**

Extrair a validação de mastery para uma exportação interna reutilizável,
adicionar a união discriminada e fazer o wrapper validar mastery antes do
preflight; somente o caminho elegível chama `resolveSkillMasteryCheck`.

- [x] **Step 4: Confirmar GREEN**

Reexecutar o foco e verificar os caminhos automático, elegível e não dominado.

- [x] **Step 5: Commit local da implementação**

```bash
git add src/modules/skill-resolution/domain/types.ts src/modules/skill-resolution/domain/resolve-skill.ts src/modules/skill-resolution/domain/resolve-character-skill-mastery.ts src/modules/skill-resolution/domain/resolve-character-skill-mastery.test.ts
git commit -m "feat: resolve absent ability in skill mastery"
```

### Task 2: API pública, gates e documentação

**Files:**
- Modify: `src/modules/skill-resolution/index.ts`
- Test: `src/modules/skill-resolution/index.test.ts`
- Modify: `docs/superpowers/plans/2026-09-07-character-skill-mastery-absent-ability.md`
- Update: nota, índice, mapa, gaps, backlog, tarefas e diário do Obsidian.

**Interfaces:**
- Consumes: `resolveCharacterSkillMasteryCheckOutcome` e seu tipo.
- Produces: barrel público validado e fatia documentada com limites e fonte.

- [x] **Step 1: Escrever teste RED do barrel**

Importar o wrapper pelo barrel e verificar `automatic-failure` em sessão com
`INT` ausente.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/skill-resolution/index.test.ts --no-file-parallelism
```

Esperado: símbolo ausente no barrel.

- [x] **Step 3: Expor função e tipo**

Adicionar o export de função e `CharacterSkillMasteryCheckOutcome` sem remover
exports existentes.

- [x] **Step 4: Validar e documentar**

Executar foco, regressão `skill-resolution`/`session-state`, suíte integral,
typecheck, lint, Prettier, build e diff check; registrar os resultados reais
no plano e no Obsidian.

- [ ] **Step 5: Commit local, aprovação e push**

```bash
git add src/modules/skill-resolution/index.ts src/modules/skill-resolution/index.test.ts docs/superpowers/plans/2026-09-07-character-skill-mastery-absent-ability.md
git commit -m "docs: close skill mastery absent ability slice"
git push origin release/general
```

`origin/main` não deve ser alterada.

## Evidência atual

- RED: foco de mastery `6/9` antes do wrapper e barrel `11/12`; as falhas
  foram os imports do novo outcome.
- GREEN: foco de mastery `9/9` e barrel `12/12`.
- Regressão `skill-resolution` + `session-state`: `519` testes aprovados.
- Suíte integral: `206` arquivos e `2.068` testes aprovados.
- Typecheck/build aprovados; lint com `0` erros e `4` avisos históricos;
  Prettier e `git diff --check` aprovados.
- Implementação local: `b41a0be`; Obsidian atualizado com nota, índice, mapa,
  gaps, backlog, tarefas e diário. O push ainda será confirmado.
