# Weaken Object Recovery Policy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Representar, validar e respeitar uma política explícita por entrada de
`Weaken`, bloqueando a recuperação automática quando `recoveryPolicy` for
`manual` sem alterar sessões legadas.

**Architecture:** Manter a política no ledger de `Weaken` e fazer o helper
privado de recuperação consultar o campo. A ausência continua significando
recuperação automática; nenhum identificador livre de trait será interpretado
como Toughness.

**Tech Stack:** TypeScript, Vitest, npm scripts, Markdown/Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-06-weaken-object-recovery-policy-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária.
- Não inferir Toughness a partir de `kind`, `VIG`, `resistencia`, descritores ou
  ID.
- Preservar a compatibilidade de `WeakenedTrait` sem `recoveryPolicy`.
- Não alterar o formato da projeção, o ledger de origem, persistência, replay,
  UI ou contratos dos executores de poder nesta fatia.
- Seguir RED → GREEN → REFACTOR e registrar evidência objetiva.

---

### Task 1: Adicionar e aplicar a política no runtime

**Files:**

- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/domain/weakened-trait.test.ts`
- Modify: `src/modules/session-state/index.ts`

**Interfaces:**

- Consumes: `WeakenedTrait`, `applySessionEvent`,
  `advanceSessionTurnDurations`.
- Produces: `WeakenedTrait.recoveryPolicy` e recuperação automática que ignora
  entradas explicitamente `manual`.

- [ ] **Step 1: Write the failing tests**

Adicionar testes para entrada manual em objeto, entrada automática no mesmo
objeto, política manual em personagem e validação de valor inválido.

- [ ] **Step 2: Run focused tests to verify they fail**

Run: `npm test -- --run src/modules/session-state/domain/weakened-trait.test.ts`

Expected: o caso manual falha porque a recuperação atual reduz a entrada.

- [ ] **Step 3: Write the minimal implementation**

Adicionar o tipo compartilhado, validar a propriedade opcional como própria,
preservá-la na clonagem e ignorar somente `manual` no helper de recuperação.

- [ ] **Step 4: Run focused tests to verify they pass**

Run: `npm test -- --run src/modules/session-state/domain/weakened-trait.test.ts src/modules/session-state/domain/session-state.test.ts`

Expected: todos os testes focados passam.

- [ ] **Step 5: Refactor only after green**

Manter a política como união pequena e a decisão no helper privado; não
introduzir inferência de Toughness nem abstração de catálogo.

- [ ] **Step 6: Run regression and static checks**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, Prettier nos arquivos
alterados e `git diff --check`.

Expected: suíte sem falhas, typecheck/diff check aprovados e somente warnings
legados de lint.

### Task 2: Atualizar o conhecimento operacional

**Files:**

- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Weaken Object Recovery Policy.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Afeta Objetos em Weaken.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/README.md`

**Interfaces:**

- Consumes: regra do PDF, testes focados e commit publicado.
- Produces: evidência separando regra, código, inferência e próxima fatia de
  propagação nos executores.

- [ ] **Step 1:** criar a nota de pesquisa com fonte, contrato, limites e links.
- [ ] **Step 2:** atualizar índice, mapas, gaps, backlog, tarefas e diário.
- [ ] **Step 3:** validar wikilinks, status e ausência de promessa de inferência
      automática.
- [ ] **Step 4:** executar revisão final e publicar a branch `release/general`.
