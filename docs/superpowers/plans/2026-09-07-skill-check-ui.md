# Skill Check UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expor o resolvedor de testes de perícia na tela existente de Perícias com CD editável e resultado explicável.

**Architecture:** `SkillsList` mantém a perícia selecionada e monta um único diálogo fora da tabela. `SkillCheckDialog` usa `resolveCharacterSkillCheckOutcome` e o d20 existente; nenhuma regra de bônus, grau ou margem será reproduzida no componente. O resultado é efêmero e não altera o documento da ficha.

**Tech Stack:** Next.js App Router, React, TypeScript, Vitest, Radix Dialog, Tailwind.

**Spec:** `docs/superpowers/specs/2026-09-07-skill-check-ui-design.md`

## Global Constraints

- Regras de Mutantes & Malfeitores permanecem nos módulos de domínio.
- O diálogo não persiste a ocorrência nem altera a ficha.
- O fluxo deve funcionar em viewport móvel e por teclado.
- Não introduzir dependência nova nem reformatar arquivos não relacionados.
- TDD: cada comportamento novo começa com um teste que falha.

---

### Task 1: Contrato visual e presenter do resultado

**Files:**

- Create: `src/components/pages/status/skills/skill-check-dialog.tsx`
- Test: `src/components/pages/status/skills/skill-check-dialog.test.tsx`

**Interfaces:**

- Consumes: `Skill`, `Attribute`, `resolveCharacterSkillCheckOutcome`, `Dialog`, `Input`, `Button`.
- Produces: `SkillCheckDialogProps` com `open`, `onOpenChange`, `skill` e `attributes`.

- [x] **Step 1: Write the failing test**

  Renderizar o diálogo com skill/attributes mockados e verificar CD inicial,
  instrução de rolagem, acessibilidade e estados de resultado representáveis.

- [x] **Step 2: Run test to verify it fails**

  Run: `npx vitest run src/components/pages/status/skills/skill-check-dialog.test.tsx`
  Expected: FAIL porque o módulo ainda não existe.

- [x] **Step 3: Write minimal implementation**

  Criar o diálogo controlado. Validar CD como inteiro finito e não negativo;
  montar `CharacterSkillCheckRequest` com `target.kind = "cd"`; usar
  `rollDice({ count: 1, faces: 20 }).selected` como roller do domínio; renderizar
  o resultado discriminado sem recalcular seus campos.

- [x] **Step 4: Run test to verify it passes**

  Run: `npx vitest run src/components/pages/status/skills/skill-check-dialog.test.tsx`
  Expected: PASS com formulário, erro de CD e resultado de sucesso/falha.

### Task 2: Integrar o diálogo à tabela de Perícias

**Files:**

- Modify: `src/components/pages/status/skills/skill-card.tsx`
- Modify: `src/components/pages/status/skills/index.tsx`
- Test: `src/components/pages/status/skills/skill-check-dialog.test.tsx`

**Interfaces:**

- Consumes: `SkillCheckDialogProps` e `SkillCard`.
- Produces: ícone de dado que abre o diálogo com o snapshot editável atual da
  perícia, sem montar portais dentro do `<tbody>`.

- [x] **Step 1: Write the failing test**

  Verificar que `SkillsList` mantém um único diálogo fora da tabela e que o
  rótulo da perícia selecionada aparece no fluxo de teste.

- [x] **Step 2: Run test to verify it fails**

  Run: `npx vitest run src/components/pages/status/skills/skill-check-dialog.test.tsx`
  Expected: FAIL porque a tabela ainda chama somente o dice system legado.

- [x] **Step 3: Write minimal implementation**

  Substituir o callback legado de rolagem por `onRoll(skillSnapshot)`, manter a
  seleção no pai e renderizar `SkillCheckDialog` após a tabela. Fechar o diálogo
  limpando a seleção; não persistir o resultado.

- [x] **Step 4: Run test to verify it passes**

  Run: `npx vitest run src/components/pages/status/skills/skill-check-dialog.test.tsx`
  Expected: PASS sem quebrar edição, busca, ordenação ou especializações.

### Task 3: Regressão e gates

**Files:**

- Modify: `docs/superpowers/plans/2026-09-07-skill-check-ui.md`
- Modify: Obsidian canônico em `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]`.

- [x] **Step 1: Run focused and related tests**

  Run: `npx vitest run src/components/pages/status/skills/skill-check-dialog.test.tsx src/modules/skill-resolution/index.test.ts`

- [x] **Step 2: Run project gates**

  Run: `npm run type`, `npm run lint`, `npm run test`, `npm run build`,
  `npx prettier --check` nos arquivos tocados e `git -c core.whitespace=cr-at-eol diff --check`.

- [x] **Step 3: Update documentation**

  Atualizar a nota canônica do domínio, mapa de cobertura, backlog, tarefas e
  README do Obsidian com fluxo, contrato, testes, limitações e commit real.

- [x] **Step 4: Commit**

  Criar um commit local somente após todos os gates passarem; não publicar sem
  autorização explícita.
