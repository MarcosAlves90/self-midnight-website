# Natureza física ou mental da ação para Paralyzed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expressar e validar a exceção de ações puramente mentais de `Paralyzed` sem quebrar chamadas legadas ainda não classificadas.

**Architecture:** `EncounterActionNature` será um tipo do domínio de encontro. O evento `spend-action` preservará o campo opcional; o guard de ações consultará o catálogo dedicado de `Paralyzed` e bloqueará somente `physical` explícito. Ataques e salvamentos encaminharão a classificação; outras operações permanecerão compatíveis e documentadas como não classificadas.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-05-paralyzed-action-nature-design.md`

## Global Constraints

- Usar como autoridade normativa o PDF primário em inglês, Cap. 1, p. 18.
- Não inferir natureza a partir de `actionType`.
- Preservar imutabilidade e o comportamento de `Immobile`/`Bound` já coberto.
- Não alterar `origin/main`; trabalhar e publicar somente em `release/general`.
- Executar TDD: observar os testes novos falharem antes de escrever código de produção.

### Task 1: Adicionar o contrato e o catálogo de Paralyzed

**Files:**

- Modify: `src/modules/encounter-state/domain/types.ts`
- Modify: `src/modules/encounter-state/domain/encounter-state.ts`
- Modify: `src/modules/encounter-state/index.ts`
- Modify: `src/modules/session-state/domain/condition-implications.ts`
- Modify: `src/modules/session-state/domain/condition-implications.test.ts`
- Modify: `src/modules/session-state/index.ts`
- Modify: `src/modules/session-state/index.test.ts`

- [x] **Step 1: Escrever testes RED**

Adicionar testes para `EncounterActionNature`, validação de natureza no evento de encontro e o catálogo/predicado bilingue de `Paralyzed`, incluindo rejeição de aliases não relacionados.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/index.test.ts
```

Esperado: falhas por ausência do tipo/validação e do catálogo/predicado.

- [x] **Step 3: Implementar o mínimo necessário**

Adicionar o tipo `EncounterActionNature`, validar o campo opcional em `spend-action`, exportar o contrato e criar `PARALYZED_CONDITION_IDS`/`isParalyzedCondition`, reutilizando o catálogo ao compor `IMMOBILE_CONDITION_IDS`.

- [x] **Step 4: Confirmar GREEN**

```bash
npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/index.test.ts
```

### Task 2: Aplicar a natureza ao guard e às APIs de ataque/salvamento

**Files:**

- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.test.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.test.ts`
- Modify: `src/modules/combat-actions/index.ts`

- [x] **Step 1: Escrever testes RED**

Cobrir bloqueio físico e aceitação mental para os dois aliases, preservação do campo no evento, ausência de mutação/roller em rejeição, compatibilidade sem natureza, não-overblocking de `Immobile` e propagação pelas requests de ataque/salvamento.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts
```

Esperado: falhas nos novos casos porque o guard ainda não recebe nem verifica `actionNature`.

- [x] **Step 3: Implementar o mínimo necessário**

Validar a natureza, consultar `isParalyzedCondition`, bloquear `physical` explícito antes de mutar, preservar a natureza no evento e encaminhar o campo nas APIs de ataque e salvamento. Exportar o tipo pelo barrel de `combat-actions`.

- [x] **Step 4: Confirmar GREEN**

```bash
npx vitest run src/modules/combat-actions/domain/consume-encounter-action.test.ts src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts
```

### Task 3: Regressão, documentação e publicação

**Files:**

- Modify: `docs/superpowers/specs/2026-09-05-paralyzed-action-nature-design.md`
- Modify: `docs/superpowers/plans/2026-09-05-paralyzed-action-nature.md`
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

Esperado: todos os comandos terminam com código 0, sem regressão conhecida.

- [x] **Step 2: Atualizar o Obsidian**

Criar `[[_Pesquisa - Paralyzed Action Nature]]`, registrar fonte primária, evidência do código, decisão de compatibilidade, limites e testes; atualizar links e backlog sem apagar pendências não cobertas.

- [x] **Step 3: Revisar, commitar e publicar**

Revisar o diff contra `ba52782`, criar o commit convencional `a99af41 feat(combat): classify paralyzed actions`, publicar em `origin/release/general` e confirmar que `origin/main` não foi alterada.
