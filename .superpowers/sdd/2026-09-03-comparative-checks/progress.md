# SDD ledger — comparative checks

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

- A comparação usa `rank` como valor explícito e não tenta descobrir automaticamente qual capacidade a ficção quer comparar.
- Graduações diferentes resolvem sem aleatoriedade; graduações iguais usam um d20 por lado.
- D20 iguais retornam empate explícito; nenhum rerrolar foi inventado para preencher uma lacuna normativa.

## Evidence

- `resolveComparativeCheck` valida labels e graduações antes de consultar o roller.
- O request é devolvido por identidade e não é mutado.
- O resultado de empate preserva `firstD20` e `secondD20` para auditoria.

## Gaps

- Adaptador para fichas, política de empate de d20, auxílio de equipe, UI, consequências, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/check-resolution` — 2 arquivos, 38 testes aprovados.
- `FULL:` `npm test -- --run` — 71 arquivos, 445 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
