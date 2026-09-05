# Plano — Bloqueio de ação de movimento para Imóvel/Paralisado

> Executar em TDD: cada comportamento novo deve falhar antes da implementação
> e passar com a menor mudança possível.

## Task 1: Registrar o contrato no guard central

**Arquivos:**

- `src/modules/combat-actions/domain/consume-encounter-action.test.ts`
- `src/modules/combat-actions/domain/consume-encounter-action.ts`

- [x] **Step 1: Escrever os testes falhando**

Adicionar uma fixture de sessão imobilizada e testes para todos os aliases de
`Immobile`/`Paralyzed`. `move` deve ser rejeitado, sem alterar o encontro.
Adicionar a matriz de ações não-movement e a precedência com `Stunned`.

- [x] **Step 2: Executar RED**

```bash
npm test -- --run src/modules/combat-actions/domain/consume-encounter-action.test.ts
```

Esperado: os novos testes de movimento falham porque o guard ainda não
consulta a projeção de movimento.

- [x] **Step 3: Implementar o mínimo**

Importar `getSessionMovementRestriction` e rejeitar apenas `move` quando o
resultado for `immobile`, depois das guards de `stunned`/`dazed`. Não alterar
tipos de requests nem classificar ações não-movement.

- [x] **Step 4: Executar GREEN**

Executar novamente o teste focado e confirmar que os testes existentes de
`Stunned`, `Asleep`, `Dazed` e `Incapacitated` permanecem verdes.

- [x] **Step 5: Commit**

```bash
git add src/modules/combat-actions/domain/consume-encounter-action.ts src/modules/combat-actions/domain/consume-encounter-action.test.ts
git commit -m "fix(combat): enforce immobile movement guard"
```

## Task 2: Verificação completa e handoff para o Obsidian

**Arquivos:**

- Verificar a especificação e este plano.
- Atualizar fora do repositório:
  `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Immobile Action Guard.md`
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
npx prettier --check src/modules/combat-actions/domain/consume-encounter-action.ts src/modules/combat-actions/domain/consume-encounter-action.test.ts docs/superpowers/specs/2026-09-05-immobile-action-guard-design.md docs/superpowers/plans/2026-09-05-immobile-action-guard.md
git diff --check
```

- [x] **Step 2: Revisar e atualizar o Obsidian**

Registrar regra do PDF, gap observado, decisão de escopo, testes, limites,
links e o estado da publicação. O heading e o status devem refletir a etapa
real (`em desenvolvimento`, `concluído` ou `bloqueado`).

- [ ] **Step 3: Commit documental e push**

```bash
git add docs/superpowers
git commit -m "docs(combat): record immobile action guard"
git push origin release/general
```

Confirmar que `origin/main` não mudou e que a árvore local está limpa.
