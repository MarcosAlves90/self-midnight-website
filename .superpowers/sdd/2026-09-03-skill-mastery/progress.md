# SDD ledger — Skill Mastery

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Política e resolução | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- Skill Mastery recebe uma lista explícita de `skillIds` dominadas, sem acoplamento a `AdvantageInstance.extension`.
- A autorização só muda a política de poder escolher 10; o cálculo usa a operação de rotina compartilhada.
- Treinamento e validação da ficha ficam no adaptador contextual.

## Evidence

- Perícia não dominada é rejeitada antes da resolução.
- Perícia dominada retorna d20 efetivo 10 e `mode: "skill-mastery"` sem aleatoriedade.
- Request e política original não são mutadas.

## Gaps

- Tradução de vantagens persistidas, UI, política de campanha, tentativa de novo, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 7 arquivos, 56 testes aprovados.
- `FULL:` `npm test -- --run` — 74 arquivos, 481 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
