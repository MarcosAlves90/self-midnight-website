# SDD ledger — effective teamwork leader

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Resultado efetivo | complete |
| 2 | API/regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- `leader` permanece bruto para auditoria; `effectiveLeader` é uma nova resolução determinística com o mesmo d20.
- O bônus total é aplicado como um modificador nomeado, evitando que a camada de aplicação replique a soma.
- Bônus zero reutiliza o resultado bruto e não cria um evento artificial.

## Evidence

- Os ajudantes são rolados uma única vez cada; a recomposição efetiva não chama roller.
- Total, margem, grau, outcome e explicação do líder efetivo são calculados por `resolveCheck`.
- Requests e resultados brutos não são mutados.

## Gaps

- Evento de sessão, seleção/limite de participantes, UI, consequências, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/check-resolution` — 2 arquivos, 46 testes aprovados.
- `FULL:` `npm test -- --run` — 72 arquivos, 459 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
