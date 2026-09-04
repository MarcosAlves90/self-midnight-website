# Character Saving Throw Modifier Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar um modificador de salvamento derivado da ficha, incluindo a projeção transitória de `Enfraquecer`, sem confundir bônus com CD.

**Architecture:** O módulo `combat-resolution` terá um adaptador puro que escolhe um dos três tipos de salvamento, reutiliza a projeção de defesas e retorna o shape mínimo de `CheckModifier`. `resolveSavingThrow` permanece estável e continua recebendo uma lista de modificadores.

**Tech Stack:** TypeScript, Vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-character-saving-throw-modifier-design.md`

## Global Constraints

- Usar o PDF em inglês, Cap. 1, p. 15; Cap. 3, pp. 109–110; e Cap. 6, p. 186.
- Reutilizar `projectCharacterDefenses`, sem duplicar soma ou mapeamento.
- Não alterar a CD do efeito nem o contrato de `SavingThrowRequest`.
- Não inferir o salvamento por texto de poder ou descritor.
- Seguir TDD com RED observável antes do código de produção.

---

### Task 1: Criar o adaptador de modificador

**Files:**

- Create: `src/modules/combat-resolution/domain/create-character-saving-throw-modifier.ts`
- Create: `src/modules/combat-resolution/domain/create-character-saving-throw-modifier.test.ts`
- Modify: `src/modules/combat-resolution/index.ts`
- Create: `docs/superpowers/specs/2026-09-03-character-saving-throw-modifier-design.md`
- Create: `docs/superpowers/plans/2026-09-03-character-saving-throw-modifier.md`

**Interfaces:**

- Consumes: `SavingThrowKind`, `CharacterDocument`-like data, `SessionState` e `projectCharacterDefenses`.
- Produces: `CharacterSavingThrowModifierRequest` e `createCharacterSavingThrowModifier`.

- [x] **Step 1: Escrever teste vermelho**

  Testar Fortitude/Resistência/Vontade, uso do modificador no `resolveSavingThrow`, perda de Vigor e rejeição de save/par inválido.

- [x] **Step 2: Confirmar RED**

  Run: `npm test -- --run src/modules/combat-resolution/domain/create-character-saving-throw-modifier.test.ts`

  Expected: FAIL porque a fábrica ainda não existe.

- [x] **Step 3: Implementar o mínimo**

  Validar o tipo, projetar as defesas, selecionar o campo correspondente e retornar `{ label, value }`.

- [x] **Step 4: Confirmar GREEN**

  Run: `npm test -- --run src/modules/combat-resolution/domain/create-character-saving-throw-modifier.test.ts`

  Expected: PASS em todos os casos.

- [x] **Step 5: Commit**

  ```bash
  git add src/modules/combat-resolution docs/superpowers/specs/2026-09-03-character-saving-throw-modifier-design.md docs/superpowers/plans/2026-09-03-character-saving-throw-modifier.md
  git commit -m "feat(combat-resolution): derive saving modifiers from characters"
  ```

### Task 2: Validar e documentar

**Files:**

- Create: `.superpowers/sdd/2026-09-03-character-saving-throw-modifier/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: resultado da Task 1, gates e hash do commit.
- Produces: ledger SDD e notas Obsidian com a distinção bônus/CD documentada.

- [x] **Step 1: Rodar gates completos**

  Run: `npm test -- --run && npm run type && npm run lint && npm run build && git diff --check`

  Expected: suíte verde; apenas os quatro warnings preexistentes conhecidos e o warning conhecido de edge runtime podem permanecer.

- [x] **Step 2: Registrar o ledger**

  Documentar RED/GREEN, contagem, gates, contrato mínimo e limites.

- [x] **Step 3: Atualizar o Obsidian**

  Registrar a regra das páginas 15/109–110, a fábrica publicada, os links e a próxima lacuna.

- [x] **Step 4: Commit e push**

  ```bash
  git add -f .superpowers/sdd/2026-09-03-character-saving-throw-modifier/progress.md
  git commit -m "docs: finalize saving throw modifier ledger"
  git push origin release/general
  ```

- [x] **Step 5: Verificar publicação**

  Run: `git status --short && git log -3 --oneline && git ls-remote origin refs/heads/release/general`

  Expected: árvore limpa e `origin/main` inalterada.
