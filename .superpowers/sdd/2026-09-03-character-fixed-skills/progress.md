# SDD ledger — character fixed skill checks

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição e adaptadores | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- `buildCharacterSkillCheckRequest` centraliza a projeção e evita três composições divergentes.
- Os adaptadores contextuais delegam as condições mecânicas a escolher 1/10/20; tempo, pressão e consequência ficam no chamador.
- O escopo continua em perícias e não altera ataques, salvamentos ou poderes.

## Evidence

- Os três modos preservam request, alvo e modificadores derivados da ficha.
- Escolher 1 mantém a validação bônus ≥ CD−1; escolher 10/20 usam d20 fixo.
- Nenhuma operação consulta aleatoriedade ou muta dados da ficha.

## Gaps

- Skill Mastery, políticas de campanha, UI, tentativa de novo, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 7 arquivos, 51 testes aprovados.
- `FULL:` `npm test -- --run` — 74 arquivos, 476 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
