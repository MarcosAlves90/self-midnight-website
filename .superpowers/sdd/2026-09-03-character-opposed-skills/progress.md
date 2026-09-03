# SDD ledger — character opposed skills

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Adaptador contextual | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- O adaptador recebe perícias já selecionadas em vez de carregar fichas, mantendo o domínio puro e evitando acoplamento ao repositório.
- Os rótulos dos lados são explícitos para que a oposição entre Enganação/Intuição, Furtividade/Percepção ou outras combinações permaneça auditável.
- A decisão de vencedor, incluindo empate, pertence exclusivamente a `resolveOpposedCheck`.

## Evidence

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 4 arquivos, 28 testes aprovados.
- `FULL:` `npm test -- --run` — 71 arquivos, 432 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada; a próxima fatia começa sobre esta release.
