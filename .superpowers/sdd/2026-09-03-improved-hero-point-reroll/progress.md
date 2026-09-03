# SDD ledger — improved hero point reroll

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Política melhorada e testes | complete |
| 2 | Regressão pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- A melhoria oficial pertence somente ao fluxo financiado por ponto heroico.
- O d20 bruto da segunda tentativa é preservado; o resultado efetivo é o maior entre o primeiro d20 e o segundo d20 ajustado.
- A autorização temporal e a origem da rolagem permanecem explícitas para a camada de aplicação/mestre.

## Evidence

- d20 bruto de 1–10 recebe +10; 11–20 permanece igual.
- O roller é consultado uma vez; o reroll genérico não recebe ajuste implícito.
- Estado, request e resultado anterior permanecem imutáveis quando a operação falha.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/hero-point-uses` — 2 arquivos, 17 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 80 arquivos, 514 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
