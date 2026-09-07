# Character Fixed Skill Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Expor outcomes de falha automática por Absent Ability nos três adaptadores de skill check fixo sem alterar seus callers legados.

**Architecture:** Um preflight interno reutilizará o `SkillCheckRequest` já construído e a consulta de restrição da sessão. Cada wrapper público retornará uma união discriminada: falha automática antes do resolver do modo, ou resultado tipado legado quando a habilidade está disponível.

**Tech Stack:** TypeScript, Vitest, módulos de domínio existentes em `src/modules/skill-resolution`.

**Spec:** `docs/superpowers/specs/2026-09-07-character-fixed-skill-absent-ability-design.md`

## Global Constraints

- Consultar o PDF inglês como autoridade para Routine Check e Absent Ability.
- Não alterar a assinatura ou o retorno dos três resolvers legados.
- Não fabricar `ResolutionResult` ou d20 para falha automática.
- Não inferir ausência por rank, `Debilitated` ou falta de snapshot.
- Manter mastery, teamwork, opposed/comparative, saves, ataques, UI e Firebase fora desta fatia.

---

### Task 1: Preflight e contratos discriminados

**Files:**
- Modify: `src/modules/skill-resolution/domain/types.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-character-fixed-skill.ts`
- Test: `src/modules/skill-resolution/domain/resolve-character-fixed-skill.test.ts`

**Interfaces:**
- Consumes: `buildCharacterSkillCheckRequest` e `getSessionCheckRestriction`.
- Produces: `CharacterFixedSkillCheckOutcome` e os três resolvers públicos de outcome.

- [x] **Step 1: Escrever testes RED**

Adicionar casos que constroem uma sessão com `INT` ausente e verificam, para
cada wrapper, `kind: "automatic-failure"`, `mode`, `requiredAbilityId: "INT"`,
`outcome: "failure"` e a ausência de `result`/`check`. Adicionar um caso
`choose-one` com bônus insuficiente para provar que a ausência tem precedência;
manter casos disponíveis para comprovar os d20 10/1/20 e a exceção legada.

- [x] **Step 2: Confirmar RED**

Executar:

```bash
npx vitest run src/modules/skill-resolution/domain/resolve-character-fixed-skill.test.ts --no-file-parallelism
```

Esperado: falha de import porque os três wrappers e o tipo ainda não existem.

- [x] **Step 3: Implementar o mínimo**

Criar a união discriminada, extrair um preflight compartilhado que retorna os
metadados de falha apenas para ausência explícita, e fazer cada wrapper montar
uma vez o request de skill. O caminho disponível deve chamar somente o resolver
fixo correspondente.

- [x] **Step 4: Confirmar GREEN**

Executar novamente o foco. Esperado: todos os casos de modos fixos passam;
nenhum resolver legado é alterado.

- [x] **Step 5: Commit local da implementação**

```bash
git add src/modules/skill-resolution/domain/types.ts src/modules/skill-resolution/domain/resolve-character-skill.ts src/modules/skill-resolution/domain/resolve-character-fixed-skill.ts src/modules/skill-resolution/domain/resolve-character-fixed-skill.test.ts
git commit -m "feat: resolve absent ability in fixed skill checks"
```

### Task 2: Barrel, regressão e documentação da fatia

**Files:**
- Modify: `src/modules/skill-resolution/index.ts`
- Test: `src/modules/skill-resolution/index.test.ts`
- Modify: `docs/superpowers/plans/2026-09-07-character-fixed-skill-absent-ability.md`
- Update: Obsidian note, index, coverage map, gaps, backlog, tasks and diary.

**Interfaces:**
- Consumes: os wrappers e `CharacterFixedSkillCheckOutcome` da Task 1.
- Produces: API pública verificada e registro rastreável da fatia.

- [x] **Step 1: Escrever teste RED do barrel**

Importar os três wrappers e o tipo pelo barrel público e verificar que cada
wrapper retorna `automatic-failure` para a sessão com `INT` ausente.

- [x] **Step 2: Confirmar RED**

Executar:

```bash
npx vitest run src/modules/skill-resolution/index.test.ts --no-file-parallelism
```

Esperado: falha de import/export até os símbolos serem expostos.

- [x] **Step 3: Expor os símbolos sem refatoração ampla**

Adicionar os três exports de função e o tipo ao barrel; não remover nem
renomear exports existentes.

- [x] **Step 4: Validar todos os gates**

Executar foco/barrel, regressão de `skill-resolution` e `session-state`, suíte
integral, typecheck, lint, Prettier, build e `git diff --check`. Registrar
quantidades reais no plano e nas notas do Obsidian.

- [x] **Step 5: Atualizar documentação canônica**

Registrar fonte PDF, contratos, invariantes, casos especiais, validação,
limites e próximo caller nas notas relacionadas, sem duplicar a pesquisa de
Absent Ability já existente.

- [ ] **Step 6: Commit local e aprovação antes do push**

```bash
git add src/modules/skill-resolution/index.ts src/modules/skill-resolution/index.test.ts docs/superpowers/plans/2026-09-07-character-fixed-skill-absent-ability.md
git commit -m "docs: close fixed skill absent ability slice"
```

Após a verificação independente e a apresentação da fatia, publicar em
`origin/release/general`; `origin/main` permanece intocada.

## Evidência atual

- RED: foco fixo `5/9` antes da implementação e barrel `11/12`; as falhas
  foram imports inexistentes dos novos wrappers.
- GREEN: foco de modos fixos `9/9` e barrel `12/12`.
- Regressão `skill-resolution` + `session-state`: `516` testes aprovados.
- Suíte integral: `206` arquivos e `2.065` testes aprovados.
- Typecheck e build aprovados; lint com `0` erros e `4` avisos históricos;
  Prettier e `git diff --check` aprovados.
- Implementação local: `f97271d`; Obsidian atualizado com a nota, índices,
  mapa, gaps, backlog, tarefas e diário. O push ainda será confirmado.
