# SDD ledger — encounter reactions

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD
- Spec: `docs/superpowers/specs/2026-09-03-encounter-reactions-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-encounter-reactions.md`

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e estado | complete |
| 2 | Ponte pública e regressão | complete |
| 3 | Documentação e gates | complete |

## Decisions

- Reação é uma ação declarada, mas não é um slot contabilizado no `ActionBudget`.
- O participante pode reagir fora do turno ativo; encontro não iniciado e participante ausente continuam sendo erros.
- `consumeEncounterAction` aceita todos os tipos declarados; ataques e salvamentos usam um validador de ações de turno para não aceitar reação acidentalmente.

## Evidence

- O ciclo vermelho falhou porque `reaction` era rejeitada pelo tipo de ação e porque o helper não estava exposto.
- A implementação separou lista de ações declaradas da lista de slots do orçamento após o validador inicialmente exigir um campo `reaction` em cada budget.
- O ciclo verde confirmou reação não ativa sem alteração do estado material e preservou os executores existentes.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/combat-actions/index.test.ts` — 2 arquivos, 46 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 81 arquivos, 530 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída localmente no commit de implementação `a623b13`; o commit documental será publicado somente em `origin/release/general`.
- `origin/main` deve permanecer intocada.
