# SDD ledger — effective power effect profile

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e validador | complete |
| 2 | Adoção pelos consumidores | complete |
| 3 | API pública, revisão e gates | complete |

## Decision log

- O perfil projeta somente campos mecânicos já modelados: rank, ação, alcance e duração.
- `EffectOptions` permanece extensível; chaves desconhecidas não são convertidas em regra.
- A ação do encontro continua explícita no request até existir um mapeamento de regras validado.

## Task 3 review notes

- Revisão local concluída: a validação de localização foi centralizada em `powers`; `power-uses` preserva `getPowerEffect` como compatibilidade e não infere ação de encontro.
- O perfil foi exposto pelo barrel público e as notas Obsidian de combate, poderes e backlog foram atualizadas.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 61 arquivos e 347 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: a projeção é única para os consumidores cobertos, mantém compatibilidade com `getPowerEffect` e não introduz semântica implícita para campos editoriais.

## Task 1 result

- `getPowerEffectProfile` centraliza `rank`, `action`, `range` e `duration` efetivos, com defaults e overrides validados.
- `getPowerEffect` foi movido para o domínio de `powers` e continua reexportado pelo adaptador interno de `power-uses`.
- Opções desconhecidas permanecem fora da semântica do perfil e os objetos de entrada não são mutados.
- `npm test -- --run src/modules/powers/domain/power-effect-profile.test.ts`: 8 testes passaram.
- `npm run type`: passou.

## Task 2 result

- `getPowerLimitEvaluations` agora usa `rank` e `range` efetivos do perfil único.
- Ataque e salvamento de poder validam pelo perfil e retornam o contexto efetivo para consumidores posteriores.
- Os contratos de ação continuam explícitos; nenhum campo de `Effect` passou a consumir ação automaticamente.
- Testes focados de poderes e usos de poder: 24 passaram.
- `npm run type`: passou.
