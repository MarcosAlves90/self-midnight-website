# Defense Projection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Centralizar a projeção das cinco defesas, incluindo perdas transitórias de `Enfraquecer`, e usar o adaptador na ficha.

**Architecture:** Um módulo de domínio puro declara o mapeamento defesa→atributo e calcula base, investimento, perda transitória e total. A ficha consome esse adaptador; o estado persistido continua guardando apenas os pontos investidos.

**Tech Stack:** TypeScript, Vitest, React, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-defense-projection-design.md`

## Global Constraints

- Usar o PDF primário em inglês, Cap. 3, pp. 109–110, e Cap. 6, p. 186 para as regras.
- Não mutar `CharacterDocument`, `SessionState` ou as coleções de atributos/defesas.
- Não criar aliases implícitos entre nomes de atributos e IDs persistidos.
- Preservar chamadas sem sessão e o significado de `defenses` como pontos investidos.
- Seguir TDD: teste vermelho observável antes do código de produção.

---

### Task 1: Definir o contrato executável da projeção

**Files:**

- Create: `src/modules/character-defense/domain/types.ts`
- Create: `src/modules/character-defense/domain/project-character-defenses.ts`
- Create: `src/modules/character-defense/domain/project-character-defenses.test.ts`
- Create: `src/modules/character-defense/index.ts`

**Interfaces:**

- Consumes: `Attribute`-like `{ id, value }[]`, `SessionState` e `getWeakenedTraitPoints`.
- Produces: `CharacterDefenseId`, `CharacterDefenseProjectionInput`, `ProjectedCharacterDefense` e `projectCharacterDefenses`.

- [ ] **Step 1: Escrever os testes vermelhos**

  Cobrir o mapeamento das cinco defesas, os totais sem sessão, a perda no atributo associado, isolamento por participante/traço, preservação do investimento e validação do par sessão/participante.

- [ ] **Step 2: Rodar os testes para confirmar RED**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-defenses.test.ts`

  Expected: FAIL porque o módulo e a função ainda não existem.

- [ ] **Step 3: Implementar o mínimo**

  Declarar o mapa fixo `aparar→LUT`, `esquiva→AGI`, `fortitude→VIG`, `resistencia→VIG`, `vontade→PRO`; localizar o atributo, obter a perda por ID quando a sessão existir e retornar `base`, `invested`, `weakened` e `total` sem alterar as entradas.

- [ ] **Step 4: Rodar o foco e confirmar GREEN**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-defenses.test.ts`

  Expected: PASS para todos os casos do contrato.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/character-defense
  git commit -m "feat(character-defense): project derived defenses"
  ```

### Task 2: Substituir a aritmética duplicada da ficha

**Files:**

- Modify: `src/components/pages/status/advanced-status/advanced-status.tsx`
- Test: `src/modules/character-defense/domain/project-character-defenses.test.ts`

**Interfaces:**

- Consumes: `projectCharacterDefenses` da Task 1.
- Produces: totais da ficha derivados pelo contrato compartilhado, sem mudança no formato persistido.

- [ ] **Step 1: Adicionar teste de integração do contrato usado pela ficha**

  Exercitar o mesmo conjunto de atributos e pontos investidos exibido pela ficha e afirmar que cada total é o valor `total` do adaptador.

- [ ] **Step 2: Rodar o teste para confirmar a lacuna**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-defenses.test.ts`

  Expected: o teste de contrato novo permanece RED até a projeção existir; não alterar produção antes da Task 1.

- [ ] **Step 3: Integrar o adaptador**

  Calcular uma projeção memoizada com `attributes` e `defenses`, substituir os cinco cálculos locais pelos campos `.total` e manter o input editável ligado a `.invested`.

- [ ] **Step 4: Rodar foco e gates**

  Run: `npm test -- --run src/modules/character-defense/domain/project-character-defenses.test.ts && npm run type && npm run lint && npm run build && git diff --check`

  Expected: PASS; warnings de lint já existentes devem ser reportados, não convertidos em escopo incidental.

- [ ] **Step 5: Commit**

  ```bash
  git add src/components/pages/status/advanced-status/advanced-status.tsx
  git commit -m "refactor(status): use shared defense projection"
  ```

### Task 3: Atualizar o SDD e o Obsidian

**Files:**

- Create: `.superpowers/sdd/2026-09-03-defense-projection/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**

- Consumes: evidência dos testes/gates e hashes das Tasks 1–2.
- Produces: ledger SDD completo, links Obsidian, limitações e próxima fatia explícitos.

- [ ] **Step 1: Registrar RED/GREEN, gates e limites no ledger**

  Incluir os comandos executados, contagens reais, warnings preexistentes e os hashes funcionais antes de publicar o ledger.

- [ ] **Step 2: Atualizar as notas**

  Registrar a regra das páginas 109–110, o mapeamento explícito, a integração da ficha e o limite de que combate ainda precisa receber um alvo derivado de ficha.

- [ ] **Step 3: Commit e push da documentação**

  ```bash
  git add -f .superpowers/sdd/2026-09-03-defense-projection/progress.md
  git commit -m "docs: finalize defense projection ledger"
  git push origin release/general
  ```

- [ ] **Step 4: Verificar publicação**

  Run: `git status --short && git log -3 --oneline && git ls-remote origin refs/heads/release/general`

  Expected: working tree limpo, `release/general` apontando para o último commit e `origin/main` não alterada.
