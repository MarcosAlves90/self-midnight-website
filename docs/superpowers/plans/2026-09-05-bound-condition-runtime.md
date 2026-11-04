# Plano — Runtime parcial de Bound

> Executar em TDD: testar a composição observável antes de alterar as
> projeções, mantendo `Impaired` explicitamente fora do escopo.

## Task 1: Catalogar Bound e projetar suas consequências

**Arquivos:**

- `src/modules/session-state/domain/condition-implications.ts`
- `src/modules/session-state/domain/condition-implications.test.ts`
- `src/modules/session-state/index.ts`
- `src/modules/session-state/index.test.ts`
- `src/modules/character-defense/domain/project-character-defenses.ts`
- `src/modules/character-defense/domain/project-character-defenses.test.ts`
- `src/modules/character-defense/domain/project-character-toughness.test.ts`
- `src/modules/session-state/domain/session-movement-restriction.test.ts`
- `src/modules/combat-actions/domain/consume-encounter-action.test.ts`

- [x] **Step 1: Escrever os testes falhando**

Cobrir o catálogo/predicate, defesa ativa zerada, Defensive Roll desativado,
movimento rejeitado e demais ações preservadas. Usar somente `bound` como ID
até existir evidência para um alias localizado.

- [x] **Step 2: Executar RED**

```bash
npm test -- --run src/modules/session-state/domain/condition-implications.test.ts src/modules/character-defense/domain/project-character-defenses.test.ts src/modules/character-defense/domain/project-character-toughness.test.ts src/modules/session-state/domain/session-movement-restriction.test.ts src/modules/combat-actions/domain/consume-encounter-action.test.ts
```

Esperado: falhas porque o catálogo não exporta `isBoundCondition`, a defesa
não projeta `bound` como `indefeso` e o movimento não o reconhece.

- [x] **Step 3: Implementar o mínimo**

Adicionar `BOUND_CONDITION_IDS`/`isBoundCondition`, incluir o ID na projeção
`immobile` e consumir o predicate na projeção de defesa. Não adicionar a
penalidade de `Impaired` nem alterar restrições de ação gerais.

- [x] **Step 4: Executar GREEN**

Executar o foco novamente e confirmar precedência, escopo por participante,
imutabilidade e compatibilidade dos casos anteriores.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state src/modules/character-defense src/modules/combat-actions/domain/consume-encounter-action.test.ts
git commit -m "feat(combat): project bound condition consequences"
```

## Task 2: Verificação completa, Obsidian e publicação

**Arquivos:**

- Verificar a especificação e este plano.
- Atualizar fora do repositório:
  `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Bound Condition Runtime.md`
- Atualizar `README.md`, `00 Índice - Gaps M&M.md`, `02 Mapa De Cobertura Atual.md`,
  `04 Gaps - Combate, Condições e Recursos De Sessão.md`,
  `10 Backlog Priorizado - Plataforma M&M.md`,
  `_Tarefas - Desenvolvimento M&M.md` e o diário de 2026-09-02.

- [x] **Step 1: Rodar os gates**

```bash
npm test -- --run
npm run type
npm run lint
npm run build
npx prettier --check src/modules/session-state/domain/condition-implications.ts src/modules/session-state/domain/condition-implications.test.ts src/modules/session-state/index.ts src/modules/session-state/index.test.ts src/modules/character-defense/domain/project-character-defenses.ts src/modules/character-defense/domain/project-character-defenses.test.ts src/modules/character-defense/domain/project-character-toughness.test.ts src/modules/session-state/domain/session-movement-restriction.test.ts src/modules/combat-actions/domain/consume-encounter-action.test.ts docs/superpowers/specs/2026-09-05-bound-condition-runtime-design.md docs/superpowers/plans/2026-09-05-bound-condition-runtime.md
git diff --check
```

- [x] **Step 2: Revisar e atualizar o Obsidian**

Registrar regra, evidência, escopo parcial, testes, limites, links e hashes
reais de implementação/documentação. O status precisa refletir a etapa real.

- [x] **Step 3: Commit documental e push**

```bash
git add docs/superpowers
git commit -m "docs(combat): record bound condition runtime"
git push origin release/general
```

Confirmar `origin/main` intacta e árvore local limpa.
