# Character Defense Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar a fábrica que transforma uma ficha em `CheckTarget` de defesa sem duplicar a projeção de atributos, investimentos e `Enfraquecer`.

**Architecture:** O módulo `combat-resolution` oferecerá um adaptador de entrada que valida o ID canônico, chama `projectCharacterDefenses` e retorna somente o contrato mínimo esperado pelo resolvedor. O resolvedor de combate continua agnóstico a fichas e aceita o mesmo `AttackRequest` de antes.

**Tech Stack:** TypeScript, Vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-character-defense-target-design.md`

## Global Constraints

- Usar o PDF em inglês, Cap. 1, p. 16; Cap. 3, pp. 109–110; e Cap. 6, p. 186.
- Reutilizar `projectCharacterDefenses`; não repetir a aritmética de total.
- Não alterar o contrato de `resolveAttack` nem criar inferências de aliases.
- Preservar imutabilidade e compatibilidade de chamadas que já fornecem `CheckTarget`.
- Seguir TDD com RED observável antes de produção.

---

### Task 1: Criar o adaptador de alvo

**Files:**

- Create: `src/modules/combat-resolution/domain/create-character-defense-target.ts`
- Create: `src/modules/combat-resolution/domain/create-character-defense-target.test.ts`
- Modify: `src/modules/combat-resolution/index.ts`
- Create: `docs/superpowers/specs/2026-09-03-character-defense-target-design.md`
- Create: `docs/superpowers/plans/2026-09-03-character-defense-target.md`

**Interfaces:**

- Consumes: `CharacterDefenseId`, `projectCharacterDefenses`, `CharacterDocument` e `SessionState`.
- Produces: `CharacterDefenseTargetRequest` e `createCharacterDefenseTarget`.

- [ ] **Step 1: Escrever teste vermelho**

  Testar os cinco labels/IDs, a soma do alvo, consumo por `resolveAttack`, perda transitória em `VIG` e rejeição de ID/par inválido.

- [ ] **Step 2: Confirmar RED**

  Run: `npm test -- --run src/modules/combat-resolution/domain/create-character-defense-target.test.ts`

  Expected: FAIL porque o módulo ainda não existe.

- [ ] **Step 3: Implementar o mínimo**

  Validar a requisição, chamar `projectCharacterDefenses`, selecionar a defesa e retornar `{ label, value: projection.total, kind: "defesa" }`.

- [ ] **Step 4: Confirmar GREEN**

  Run: `npm test -- --run src/modules/combat-resolution/domain/create-character-defense-target.test.ts`

  Expected: PASS em todos os casos.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/combat-resolution docs/superpowers/specs/2026-09-03-character-defense-target-design.md docs/superpowers/plans/2026-09-03-character-defense-target.md
  git commit -m "feat(combat-resolution): build defense targets from characters"
  ```

### Task 2: Rodar gates e publicar o ledger

**Files:**

- Create: `.superpowers/sdd/2026-09-03-character-defense-target/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: resultado da Task 1, gates e hash do commit.
- Produces: ledger SDD e notas Obsidian com evidência, limite e próxima fatia.

- [ ] **Step 1: Validar tudo**

  Run: `npm test -- --run && npm run type && npm run lint && npm run build && git diff --check`

  Expected: suíte verde; lint pode manter apenas os quatro warnings preexistentes conhecidos e build pode manter o warning conhecido de edge runtime.

- [ ] **Step 2: Registrar o ledger**

  Documentar RED/GREEN, contagem da suíte, gates, decisões e limitação de não alterar o contrato de `resolveAttack`.

- [ ] **Step 3: Atualizar o Obsidian**

  Registrar a regra do livro, o adaptador publicado, links para spec/plano e a próxima lacuna de targets de salvamento/efeitos derivados.

- [ ] **Step 4: Commit e push**

  ```bash
  git add -f .superpowers/sdd/2026-09-03-character-defense-target/progress.md
  git commit -m "docs: finalize character defense target ledger"
  git push origin release/general
  ```

- [ ] **Step 5: Verificar publicação**

  Run: `git status --short && git log -3 --oneline && git ls-remote origin refs/heads/release/general`

  Expected: árvore limpa e branch publicada; `origin/main` permanece fora do escopo.
