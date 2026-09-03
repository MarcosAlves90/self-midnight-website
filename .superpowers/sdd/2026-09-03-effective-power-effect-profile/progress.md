# SDD ledger — effective power effect profile

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e validador | complete |
| 2 | Adoção pelos consumidores | in progress |
| 3 | API pública, revisão e gates | not started |

## Decision log

- O perfil projeta somente campos mecânicos já modelados: rank, ação, alcance e duração.
- `EffectOptions` permanece extensível; chaves desconhecidas não são convertidas em regra.
- A ação do encontro continua explícita no request até existir um mapeamento de regras validado.

## Task 1 result

- `getPowerEffectProfile` centraliza `rank`, `action`, `range` e `duration` efetivos, com defaults e overrides validados.
- `getPowerEffect` foi movido para o domínio de `powers` e continua reexportado pelo adaptador interno de `power-uses`.
- Opções desconhecidas permanecem fora da semântica do perfil e os objetos de entrada não são mutados.
- `npm test -- --run src/modules/powers/domain/power-effect-profile.test.ts`: 8 testes passaram.
- `npm run type`: passou.
