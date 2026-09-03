# SDD ledger — power attack consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição operacional | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A consequência é explícita e não deriva do catálogo do `Power`.
- O uso singular será um wrapper da API plural.
- Resolução/ação e sessão continuam delegadas aos módulos existentes.

## Task 1 result

- `executePowerAttackWithConsequences` compõe `executePowerAttack` com `applyAttackConsequences`; a API singular preserva o formato de um evento.
- Hit aplica eventos ordenados, miss retorna no-op e lista vazia é rejeitada antes da rolagem.
- `npm test -- --run src/modules/power-uses/domain/execute-power-attack-consequence.test.ts`: 6 testes passaram.
- `npm run type`: passou.

## Task 2 result

- As APIs singular/plural de consequência de ataque e seus tipos foram expostas pelo barrel público de `power-uses`.
- O teste de contrato confirmou dois eventos após um ataque acertado.
- Testes focados de uso de poder e aplicação de ataque: 31 passaram.
- `npm run type`: passou.
