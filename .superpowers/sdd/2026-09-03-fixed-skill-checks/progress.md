# SDD ledger — fixed skill checks

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Operações de domínio | complete |
| 2 | API pública e regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decisions

- Escolher 1 impõe a pré-condição mecânica bônus ≥ CD−1; escolher 20 deixa tempo e consequências para o chamador.
- As operações usam `resolveSkillCheck` com d20 fixo e não consultam aleatoriedade.
- O escopo continua restrito a perícias; ataques, salvamentos e poderes precisam de políticas próprias.

## Evidence

- Escolher 1 retorna sucesso mínimo quando elegível e rejeita bônus insuficiente.
- Escolher 20 preserva a mesma composição, CD, margem, grau e explicação com d20 20.
- Requests originais não são mutadas e a API normal permanece disponível.

## Gaps

- Políticas de campanha/Skill Mastery, integração de fichas/UI, tentativa de novo, log e persistência continuam fora desta fatia.

## Verification

- `FOCUSED:` `npm test -- --run src/modules/skill-resolution` — 6 arquivos, 45 testes aprovados.
- `FULL:` `npm test -- --run` — 73 arquivos, 470 testes aprovados.
- `TYPE:` `npm run type` — aprovado.
- `LINT:` `npm run lint` — 0 erros e 4 avisos preexistentes em arquivos de configuração/scripts.
- `BUILD:` `npm run build` — produção compilada e 18 rotas geradas; permanece o aviso conhecido de edge runtime.
- `DIFF:` `git diff --check` — aprovado.

## Closure

- A fatia está concluída e pronta para publicação em `origin/release/general`.
- A `origin/main` deve permanecer intocada.
