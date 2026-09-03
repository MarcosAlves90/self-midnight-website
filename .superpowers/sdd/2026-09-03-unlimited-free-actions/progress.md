# SDD ledger — unlimited free actions

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD
- Spec: `docs/superpowers/specs/2026-09-03-unlimited-free-actions-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-unlimited-free-actions.md`

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Regressão no estado e executores | complete |
| 2 | Implementação compatível | complete |
| 3 | Documentação e gates | complete |

## Decisions

- O marcador numérico `free` foi mantido para não quebrar o shape persistido do encontro.
- A ação livre continua sendo um evento validado, mas não é contabilizada como saldo consumível; a mudança material é idempotente.
- Nenhuma regra de ações padrão/movimento, conversão, esforço extra ou reação foi alterada nesta fatia.

## Evidence

- O ciclo vermelho falhou porque a primeira ação livre zerava `free` e a repetição era bloqueada pelo saldo.
- O ciclo verde confirmou duas ações livres consecutivas com `changed: false` e o estado material inalterado.
- Os executores de salvamento e a API pública continuam aceitando `actionType: "free"`.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/combat-actions/domain/execute-saving-throw.test.ts src/modules/combat-actions/index.test.ts` — 3 arquivos, 52 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 81 arquivos, 528 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída localmente no commit de implementação `74ca225`; o commit documental será publicado somente em `origin/release/general`.
- `origin/main` deve permanecer intocada.
