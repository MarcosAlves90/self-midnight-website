# SDD ledger — teamwork checks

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

- O líder recebe um alvo explícito; cada ajudante é resolvido contra CD 10.
- O resultado de cada ajudante permanece disponível, inclusive falha e bônus individual.
- O resolvedor calcula o total do auxílio, mas não aplica o bônus ao líder nem escolhe limites narrativos.
- Falha concede +0; sucesso concede +2 mais uma unidade por cada faixa completa de 10 pontos acima de 10.

## Evidence

- Toda a request é validada antes da primeira rolagem.
- A sequência de rolagens é líder seguida pelos ajudantes, uma por participante.
- `resolveCheck` continua responsável por total, margem, grau e resultado natural.

## Gaps

- Adaptador para fichas, seleção de participantes, limite contextual, aplicação do bônus ao teste final, UI, consequências, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/check-resolution` — 2 arquivos, 44 testes aprovados.
- `FULL:` `npm test -- --run` — 71 arquivos, 451 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
