# SDD ledger — contextual effective teamwork leader

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e adaptador | complete |
| 2 | API/regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- O adaptador mantém o resultado bruto e propaga a saída efetiva do núcleo, sem recalcular auxílio.
- `effectiveLeader` usa o mesmo identificador do participante e o mesmo d20 do resultado bruto.
- A camada contextual não persiste nem aplica consequência.

## Evidence

- O líder efetivo chega ao retorno com `actorId`, `skillId`, total, margem, grau e explicação.
- A mesma chamada continua rolando líder e ajudantes uma vez cada.
- A request original e as listas de fichas não são mutadas.

## Gaps

- Evento de sessão, seleção/limite de participantes, UI, aplicação persistida, consequências, log e histórico continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 5 arquivos, 34 testes aprovados.
- `FULL:` `npm test -- --run` — 72 arquivos, 459 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
