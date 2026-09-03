# SDD ledger — plan: docs/superpowers/plans/2026-09-03-encounter-actions.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Orçamento e consumo de ações | complete |
| 2 | Barrel público e documentação | complete |

## TDD execution log

- RED: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts` executou 34 testes e falhou em 11 casos porque `actionsByParticipant` e `spend-action` ainda não existiam.
- GREEN: o mesmo teste focado passou com 34 testes após a implementação mínima.
- Task 2 RED: `npm run type` falhou com TS2305 em `src/modules/encounter-state/index.test.ts` porque `ActionBudget` e `EncounterActionType` ainda não eram exportados pela raiz do módulo.
- Task 2 GREEN: `npm test -- --run src/modules/encounter-state/index.test.ts` passou com 1 teste; `npm run type` passou após exportar `ActionBudget` e `EncounterActionType` em `src/modules/encounter-state/index.ts`.

## Task 1 — resultado

- `EncounterActionType` define `standard`, `move` e `free`; `ActionBudget` mantém uma unidade inicial por slot.
- `createEncounterState` começa com `actionsByParticipant: {}`; `start-encounter` cria orçamento para todos.
- `spend-action` valida início, participante ativo, ID, tipo e saldo; decrementa somente o slot selecionado.
- `advance-turn` reinicia somente o novo ativo e preserva orçamento dos demais e a rodada.
- As transições clonam mapas/orçamentos e preservam participantes, eventos e estados anteriores sem mutação.

## Arquivos da Task 1

- `src/modules/encounter-state/domain/types.ts`
- `src/modules/encounter-state/domain/encounter-state.ts`
- `src/modules/encounter-state/domain/encounter-state.test.ts`
- `.superpowers/sdd/2026-09-03-encounter-actions/progress.md`

## Task 2 — resultado

- `src/modules/encounter-state/index.test.ts` valida que `ActionBudget` e `EncounterActionType` podem ser importados da raiz pública do módulo.
- `src/modules/encounter-state/index.ts` exporta os dois tipos novos preservando os exports públicos existentes.

## Arquivos da Task 2

- `src/modules/encounter-state/index.ts`
- `src/modules/encounter-state/index.test.ts`
- `.superpowers/sdd/2026-09-03-encounter-actions/progress.md`
