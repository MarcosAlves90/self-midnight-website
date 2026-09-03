# SDD ledger — routine opposed checks

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e resolvedor | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- O lado ativo recebe um `ResolutionResult`; o lado passivo retorna apenas o total de rotina auditável, porque não houve um segundo teste contra o ativo.
- A CD passiva é exatamente `10 + soma dos modificadores` do lado de rotina.
- A camada de domínio não decide se a ficção permite rotina nem carrega sessão ou fichas.

## Evidence

- `resolveRoutineOpposedCheck` valida ambos os lados antes de chamar o roller.
- O resultado ativo reutiliza `resolveCheck`, preservando margem, grau, explicação e resultados naturais.
- O lado de rotina nunca chama o roller e não sofre uma falsa resolução recíproca.

## Gaps

- Política contextual, Skill Mastery, adaptador de fichas, UI, consequências, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/check-resolution` — 2 arquivos, 31 testes aprovados.
- `FULL:` `npm test -- --run` — 71 arquivos, 438 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
