# SDD ledger — saving consequence table

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Seletor puro | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A tabela é fornecida pelo chamador; o motor não associa automaticamente um efeito a uma regra.
- A seleção usa a magnitude do grau negativo e escolhe o maior limiar alcançado.
- Seleção não aplica `SessionState`; composição de eventos continua separada.

## Task 1 result

- `selectSavingThrowConsequences` valida a resolução e a tabela, escolhendo o maior limiar alcançado por uma falha.
- Resistência ou ausência de limiar retornam seleção vazia; a lista selecionada preserva a ordem declarada.
- `npm test -- --run src/modules/combat-consequences/domain/select-saving-throw-consequences.test.ts`: 9 testes passaram.
- `npm run type`: passou.

## Task 2 result

- `selectSavingThrowConsequences`, `SavingThrowConsequenceRule` e `SavingThrowConsequenceSelection` foram expostos pelo barrel público de `combat-consequences`.
- O teste de contrato confirmou a seleção de uma consequência por importação pública.
- Testes focados de seleção, barrel e consequências: 27 passaram.
- `npm run type`: passou.
