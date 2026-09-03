# SDD ledger — check reroll

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato, resolvedor e testes | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- O reroll recebe o `ResolutionResult` anterior e não substitui nem muta esse resultado.
- O novo teste reutiliza o `kind`, modificadores e alvo originais; somente o d20 muda.
- Gasto de ponto heroico, limites narrativos e persistência ficam fora desta operação mecânica.

## Evidence

- O resultado anterior é validado antes de chamar o roller.
- O roller é consultado uma vez e o novo resultado passa pelo `resolveCheck` comum, incluindo resultados naturais.
- Requests e coleções compartilhadas permanecem imutáveis.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/check-resolution` — 4 arquivos, 52 testes aprovados.
- `TYPE:` `npm run type -- --pretty false` — aprovado.
- `FULL:` `npm test -- --run` — 77 arquivos, 494 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
