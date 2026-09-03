# SDD ledger — hero point reroll

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição transacional e testes | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- A operação compõe `rerollCheck` com `spend-hero-point` usando propósito `reroll`.
- O evento de gasto é aplicado em uma transição pura antes da rolagem; se a resolução falhar, essa cópia é descartada e nenhum estado parcial é exposto.
- Estados legados sem `heroPoints` continuam usando a normalização já definida pelo `session-state`.

## Evidence

- Participante ausente e saldo vazio falham antes de consultar o roller.
- Sucesso retorna nova resolução, tentativa anterior, evento auditável e saldo decrementado em exatamente um.
- Erros do roller ou do contexto anterior não mutam o estado recebido.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/hero-point-uses` — 2 arquivos, 7 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 79 arquivos, 501 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
