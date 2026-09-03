# SDD ledger — character Skill Mastery

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Adaptador contextual e testes | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- O adaptador recebe a ficha e uma lista explícita de IDs dominados.
- A projeção contextual é feita por `buildCharacterSkillCheckRequest`; a autorização e o d20 fixo pertencem à política genérica.
- `AdvantageInstance.extension` não é interpretado até haver um formato persistido estável.

## Evidence

- A ficha real compõe atributo, graduações, outros e circunstâncias antes do teste.
- Perícia não dominada, treinamento ausente e atributo ausente falham antes da resolução.
- A operação usa d20 efetivo 10, não consulta aleatoriedade e não muta a entrada.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 8 arquivos, 63 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `FULL:` `npm test -- --run` — 75 arquivos, 488 testes aprovados.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
