# SDD ledger — power saving consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e composição | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A API plural é aditiva; `executePowerSavingThrowWithConsequence` permanece compatível.
- A consequência é explícita e não é inferida de campos editoriais do poder.
- O salvamento e o consumo de ação continuam centralizados em `executePowerSavingThrow`.

## Task 1 result

- `executePowerSavingThrowWithConsequences` executa uma resolução de salvamento e delega a aplicação da lista para `applySavingThrowConsequences`.
- A API singular foi preservada e passou a reutilizar a composição plural com uma lista de um item.
- O fluxo plural cobre ordem de eventos, resistência, lista vazia antes do consumo, erro posterior sem transição parcial e imutabilidade.
- `npm test -- --run src/modules/power-uses/domain/execute-power-saving-consequence.test.ts`: 10 testes passaram.
- `npm run type`: passou.

## Task 2 result

- A função plural e seus tipos foram expostos pelo barrel público de `power-uses`.
- O teste de contrato confirmou duas consequências através da API pública.
- Testes focados de `power-uses`: 22 passaram.
- `npm run type`: passou.
