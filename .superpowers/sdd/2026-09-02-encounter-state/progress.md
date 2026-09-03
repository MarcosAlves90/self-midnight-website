# SDD ledger — plan: docs/superpowers/plans/2026-09-02-encounter-state.md

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e transições do encontro | complete |
| 2 | Barrel público e documentação | pending |

## TDD execution log

- RED: `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts` falhou na coleta porque `./encounter-state` ainda não existia.
- GREEN: o mesmo teste focado passou com 20 testes após a implementação mínima.
- Validação adicional: `npm run type` passou (`tsc --noEmit`); `git diff --check` passou sem saída.
- A cobertura inclui criação, ordenação por iniciativa/desempate/ID, validação de IDs/rótulos/números, add/set/remove antes do início, bloqueio pós-início, start/advance/wrap, idempotência e imutabilidade.
- O núcleo permanece separado de `session-state` e não importa UI, Firebase, `CharacterDocument` ou barrel.

## Arquivos da Task 1

- `src/modules/encounter-state/domain/types.ts`
- `src/modules/encounter-state/domain/encounter-state.ts`
- `src/modules/encounter-state/domain/encounter-state.test.ts`
- `.superpowers/sdd/2026-09-02-encounter-state/progress.md`
