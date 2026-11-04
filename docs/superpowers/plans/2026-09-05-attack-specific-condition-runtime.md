# Runtime de condições específicas de ataque — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to execute this plan task-by-task.

**Goal:** Projetar `Attack Impaired` e `Attack Disabled` no runtime de checks de ataque, sem vazar o escopo para outros checks.

**Architecture:** Catálogos dedicados identificam as variantes. Um projetor compartilhado aplica condições genéricas a qualquer `CheckKind` e condições específicas somente ao ataque, com precedência local de `Disabled` sobre `Impaired`. O helper de ataque reutiliza o projetor.

**Tech Stack:** TypeScript, Vitest, Prettier, ESLint, TypeScript compiler, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-05-attack-specific-condition-runtime-design.md`

## Global Constraints

- Usar o PDF primário em inglês, Cap. 1, p. 17, como autoridade normativa.
- Não inferir escopo por `components`, label, nome do poder ou tradução.
- Não adicionar aliases não confirmados nem alterar o contrato de `Fighting`/`Perception`.
- Preservar imutabilidade, compatibilidade das chamadas existentes e `origin/main`.
- Executar TDD: testes novos devem falhar antes da implementação de produção.

### Task 1: Catálogos e projetor de condições

**Files:**

- Modify: `src/modules/session-state/domain/condition-implications.ts`
- Modify: `src/modules/session-state/domain/condition-implications.test.ts`
- Add: `src/modules/session-state/domain/session-condition-modifiers.ts`
- Add: `src/modules/session-state/domain/session-condition-modifiers.test.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/index.ts`
- Modify: `src/modules/session-state/index.test.ts`

- [x] **Step 1: Escrever testes RED**

Cobrir catálogo/predicados, projeção específica apenas para `ataque`, precedência independente da ordem e rejeição de aliases/escopos não confirmados.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/domain/session-condition-modifiers.test.ts src/modules/session-state/domain/session-state.test.ts src/modules/session-state/index.test.ts
```

- [x] **Step 3: Implementar o mínimo necessário**

Adicionar catálogos/predicados dedicados e extrair a regra de projeção compartilhada. Atualizar `collectTemporaryModifiers` sem modificar o comportamento das consultas por `source`.

- [x] **Step 4: Confirmar GREEN**

Executar novamente a suíte focada.

### Task 2: Integrar ao caminho de ataques

**Files:**

- Modify: `src/modules/session-state/domain/session-attack-modifiers.ts`
- Modify: `src/modules/session-state/domain/session-attack-modifiers.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`

- [x] **Step 1: Escrever testes RED**

Verificar penalidade do atacante, precedência, isolamento do alvo e integração em `executePowerAttack` sem mutação.

- [x] **Step 2: Rodar os testes focados e confirmar RED**

```bash
npx vitest run src/modules/session-state/domain/session-attack-modifiers.test.ts src/modules/power-uses/domain/execute-power-attack.test.ts
```

- [x] **Step 3: Implementar o mínimo necessário**

Reutilizar o projetor compartilhado no helper já usado por ataques de poderes.

- [x] **Step 4: Confirmar GREEN**

Executar novamente a suíte focada.

### Task 3: Regressão, documentação e publicação

**Files:**

- Modify: `docs/superpowers/specs/2026-09-05-attack-specific-condition-runtime-design.md`
- Modify: `docs/superpowers/plans/2026-09-05-attack-specific-condition-runtime.md`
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

Criar `[[_Pesquisa - Attack Specific Condition Runtime]]`, registrar fonte p. 17, evidência, decisão de escopo, limites e resultados; atualizar índice/backlog/diário sem remover pendências não cobertas.

- [x] **Step 3: Revisar, commitar e publicar**

Criar o commit convencional `e986f5e feat(session): project attack-specific conditions` e publicar somente em `origin/release/general`, confirmando que `origin/main` permanece inalterada.
