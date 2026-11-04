# Character Opposed Skill Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Adicionar outcome de falha automática aos opposed skill checks de personagem sem rolar lados inelegíveis ou alterar o resolver legado.

**Architecture:** Um helper de domínio reutilizável consulta a habilidade canônica de cada lado. O wrapper faz preflight dos dois lados; se houver ausência, retorna falhas e vencedor determinístico, caso contrário delega ao resolver atual.

**Tech Stack:** TypeScript, Vitest, módulos de domínio existentes em `src/modules/skill-resolution`.

**Spec:** `docs/superpowers/specs/2026-09-07-character-opposed-skill-absent-ability-design.md`

## Global Constraints

- Consultar o PDF inglês, Cap. 1 p. 13 e Cap. 3 p. 109.
- Não fabricar d20, `ResolutionResult` ou grau de teamwork.
- Preservar `resolveOpposedCharacterSkillCheck`.
- Não inferir ausência por rank, `Debilitated` ou metadata ausente.
- Manter teamwork, salvamentos, ataques, UI e Firebase fora da fatia.

---

### Task 1: Preflight compartilhado e outcome opposed

**Files:**

- Modify: `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- Modify: `src/modules/skill-resolution/domain/types.ts`
- Modify: `src/modules/skill-resolution/domain/resolve-opposed-character-skill.ts`
- Test: `src/modules/skill-resolution/domain/resolve-opposed-character-skill.test.ts`

**Interfaces:**

- Consumes: `getSessionCheckRestriction` e o resolver opposed legado.
- Produces: `CharacterOpposedSkillCheckOutcome` e `resolveOpposedCharacterSkillCheckOutcome`.

- [x] **Step 1: Escrever testes RED**

Adicionar casos com primeiro ausente, segundo ausente, ambos ausentes e nenhum
ausente. Verificar `failures`, vencedor, ausência de `check`/d20,
não-rolagem, delegação do caminho legado e imutabilidade.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/skill-resolution/domain/resolve-opposed-character-skill.test.ts --no-file-parallelism
```

Esperado: falha de import do novo wrapper.

- [x] **Step 3: Implementar o mínimo**

Extrair helper para consultar uma `Skill` com sessão/participante, generalizar
o tipo de detalhes de falha e retornar o outcome automático antes do resolver.
Com ausência única o lado oposto vence; com duas, `winner: none`.

- [x] **Step 4: Confirmar GREEN**

Reexecutar o foco e validar os quatro cenários.

- [x] **Step 5: Commit local da implementação**

```bash
git add src/modules/skill-resolution/domain/resolve-character-skill.ts src/modules/skill-resolution/domain/types.ts src/modules/skill-resolution/domain/resolve-opposed-character-skill.ts src/modules/skill-resolution/domain/resolve-opposed-character-skill.test.ts
git commit -m "feat: resolve absent ability in opposed skill checks"
```

### Task 2: API pública, gates e documentação

**Files:**

- Modify: `src/modules/skill-resolution/index.ts`
- Test: `src/modules/skill-resolution/index.test.ts`
- Modify: `docs/superpowers/plans/2026-09-07-character-opposed-skill-absent-ability.md`
- Update: nota, índice, mapa, gaps, backlog, tarefas e diário do Obsidian.

**Interfaces:**

- Consumes: `resolveOpposedCharacterSkillCheckOutcome` e seu tipo.
- Produces: barrel público validado e registro da decisão sobre dois lados ausentes.

- [x] **Step 1: Escrever teste RED do barrel**

Importar o wrapper pelo barrel e verificar vitória do lado oposto sem rolagem.

- [x] **Step 2: Confirmar RED**

```bash
npx vitest run src/modules/skill-resolution/index.test.ts --no-file-parallelism
```

Esperado: símbolo ausente no barrel.

- [x] **Step 3: Expor função e tipo**

Adicionar os exports novos sem remover os existentes.

- [x] **Step 4: Validar e documentar**

Executar foco, regressão `skill-resolution`/`session-state`, suíte integral,
typecheck, lint, Prettier, build e diff check; registrar resultados reais no
plano e no Obsidian.

- [x] **Step 5: Commit local, aprovação e push**

```bash
git add src/modules/skill-resolution/index.ts src/modules/skill-resolution/index.test.ts docs/superpowers/plans/2026-09-07-character-opposed-skill-absent-ability.md
git commit -m "docs: close opposed skill absent ability slice"
git push origin release/general
```

`origin/main` permanece intocada.

## Evidência de execução — 2026-09-07

- RED: foco opposed `5 passed / 4 failed` e barrel `12 passed / 1 failed`,
  ambos falhando apenas pela API ainda inexistente.
- GREEN: foco opposed `9 passed`; barrel `13 passed`.
- Regressão `skill-resolution` + `session-state`: `524 passed`.
- Suíte integral: `206` arquivos e `2.073` testes aprovados.
- Gates: `npm run type`, `npm run lint`, Prettier, `git diff --check` e
  `npm run build` aprovados; lint manteve quatro warnings preexistentes.
- Implementação: wrapper público, preflight compartilhado e tipos
  discriminados; o resolver legado permaneceu inalterado em comportamento.
- Limite: teamwork não foi acoplado porque o PDF exige agregar graus dos
  ajudantes (Cap. 1, p. 16) e não define grau numérico para falha automática.
