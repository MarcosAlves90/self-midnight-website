# SDD ledger — character comparative skills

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

## Decisions

- A comparação contextual usa somente `Skill.value`; atributo, `others`, circunstância e esforço extra ficam fora por definição da regra.
- O adaptador recebe duas perícias já selecionadas e mantém ids explícitos.
- A decisão de desempate pertence exclusivamente ao núcleo comparativo.

## Evidence

- Graduações diferentes não consultam roller; empate consulta exatamente dois d20.
- Graduação ausente é zero; valor fracionário, negativo ou não finito é rejeitado antes da rolagem.
- Request e skills originais não são mutados.

## Gaps

- Seleção na UI, política para empate de d20, integração de sessão, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 6 arquivos, 40 testes aprovados.
- `FULL:` `npm test -- --run` — 73 arquivos, 465 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
