# Encaminhamento de natureza de ação em usos de poder — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to execute this plan task-by-task.

**Goal:** Transportar `EncounterActionNature` pelos wrappers de ataque e salvamento de poderes até o guard de ações.

**Architecture:** A natureza permanece opcional no request contextual de uso e é validada com o validador central do encontro. Os wrappers compostos reutilizam o request base; quando precisam reconstruir o primeiro alvo, copiam o campo sem duplicar classificação ou criar heurísticas. Resoluções adicionais puras não recebem um envelope de ação.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-05-power-action-nature-forwarding-design.md`

## Global Constraints

- Usar o PDF primário em inglês, Cap. 1, p. 18, como autoridade normativa.
- Não inferir natureza por descritor, alcance, nome ou `actionType`.
- Reutilizar `validateEncounterActionNature` e preservar requests legados.
- Rejeitar propriedades herdadas e valores inválidos antes de roller/mutação.
- Não alterar `origin/main`.
- Executar TDD: observar RED antes do código de produção.

### Task 1: Encaminhar natureza em ataque e salvamento de poder

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

- [x] **Step 1: Escrever testes RED**

Cobrir bloqueio físico para ambos os wrappers, aceitação mental, preservação no evento/resultado, rejeição de valor inválido e compatibilidade legada.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts
```

- [x] **Step 3: Implementar o mínimo necessário**

Adicionar o campo opcional, validar propriedade/natureza e encaminhar a natureza aos executores de combate.

- [x] **Step 4: Confirmar GREEN**

Executar novamente a suíte focada.

### Task 2: Confirmar composição e regressão

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-split.test.ts`
- Inspect: `src/modules/power-uses/domain/execute-power-saving-throw-with-session.ts`

- [x] **Step 1: Escrever testes RED**

Verificar que Homing, Multiattack e Split mantêm a natureza no envelope da ação; o wrapper com sessão foi inspecionado porque já usa composição por spread.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts src/modules/power-uses/domain/execute-power-attack-split.test.ts
```

- [x] **Step 3: Implementar o mínimo necessário**

Preservar o request base nas composições existentes e corrigir somente a perda demonstrada nos reconstrutores de Multiattack/Split. A ausência em resoluções adicionais puras é intencional.

- [x] **Step 4: Confirmar GREEN**

Executar novamente a suíte focada.

### Task 3: Regressão, documentação e publicação

**Files:**

- Modify: `docs/superpowers/specs/2026-09-05-power-action-nature-forwarding-design.md`
- Modify: `docs/superpowers/plans/2026-09-05-power-action-nature-forwarding.md`
- Modify: Obsidian `6.1 [AI SYSTEM]` ledger, índice, backlog, README e diário.

- [x] **Step 1: Verificar a suíte e a qualidade**

```bash
npx prettier --write <arquivos alterados>
npm test
npm run type
npm run lint
npm run build
git diff --check
```

- [x] **Step 2: Atualizar o Obsidian**

Criar `[[_Pesquisa - Power Action Nature Forwarding]]`, registrar a fonte p. 18, o gap dos wrappers, evidência, compatibilidade, limites e testes; atualizar índice/backlog/diário.

- [x] **Step 3: Revisar, commitar e publicar**

Criar commit convencional e publicar somente em `origin/release/general`, confirmando que `origin/main` permanece inalterada.

Resultado: `ea3a3b8` publicado em `origin/release/general`; o Obsidian foi
atualizado com a regra da p. 18, evidência do código, testes, limites e
links entre índice, cobertura, gaps, backlog, tarefas e diário.
