# SDD ledger — power saving consequence table

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Integração de domínio | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- A tabela é fornecida pelo chamador e continua separada do catálogo do `Power`.
- Resolução, seleção e aplicação são três etapas compostas por módulos já testados.
- Falha estrutural da tabela deve ser detectada antes de rolar; consequência inválida é rejeitada pelo aplicador sem mutar entradas.

## Task 1 result

- `executePowerSavingThrowWithConsequenceTable` valida a tabela antes da rolagem, executa uma resolução/ação, seleciona pelo grau e aplica a lista selecionada.
- Resistência e threshold não alcançado retornam `application: null`; falha posterior de item não expõe estado parcial.
- Testes de integração e seleção: 15 passaram.
- `npm run type`: passou.

## Task 2 result

- `executePowerSavingThrowWithConsequenceTable` e seus tipos foram expostos pelo barrel público de `power-uses`.
- `validateSavingThrowConsequenceRules` foi exposto pelo barrel público de `combat-consequences` para bloquear tabelas inválidas antes da rolagem.
- O teste de contrato confirmou execução de tabela por imports públicos.
- Testes focados de integração, seleção e barrels: 25 passaram.
- `npm run type`: passou.
