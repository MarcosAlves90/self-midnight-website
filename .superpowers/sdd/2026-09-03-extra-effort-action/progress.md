# SDD ledger — extra effort action

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD
- Spec: `docs/superpowers/specs/2026-09-03-extra-effort-action-design.md`
- Plan: `docs/superpowers/plans/2026-09-03-extra-effort-action.md`

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Concessão no encontro | complete |
| 2 | Caso de uso entre estados | complete |
| 3 | Documentação e gates | complete |

## Decisions

- O benefício `action` é representado por evento de sessão e evento de encontro distintos, preservando a separação dos estados.
- A concessão de ação exige origem `extra-effort` e limita-se a `standard` ou `move` para o participante ativo.
- A sessão registra uma fadiga pendente, mas a aplicação desse custo continua sendo uma transição posterior e idempotente.
- O caso de uso aplica a sessão antes do encontro, mas só retorna o conjunto se ambos os eventos forem aceitos; não há estado parcial exposto.

## Evidence

- O ciclo vermelho falhou primeiro com `grant-action` não suportado e depois com o módulo de caso de uso ausente; o stub confirmou falha comportamental antes da implementação.
- O ciclo verde confirmou 4 testes de domínio, 1 contrato público e 44 testes do encontro; o domínio também cobriu source/action inválidos.
- O estado original e o evento permanecem imutáveis; repetição do mesmo `turnKey` é rejeitada antes de nova concessão.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/extra-effort-uses/domain/execute-extra-effort-action.test.ts src/modules/extra-effort-uses/index.test.ts src/modules/encounter-state/domain/encounter-state.test.ts` — 3 arquivos, 49 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 83 arquivos, 537 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída no commit de implementação `0facb8a`; o commit documental será publicado somente em `origin/release/general`.
- `origin/main` deve permanecer intocada.
