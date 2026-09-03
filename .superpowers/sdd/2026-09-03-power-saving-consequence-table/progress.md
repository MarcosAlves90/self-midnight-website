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
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A tabela é fornecida pelo chamador e continua separada do catálogo do `Power`.
- Resolução, seleção e aplicação são três etapas compostas por módulos já testados.
- Falha estrutural da tabela deve ser detectada antes de rolar; consequência inválida é rejeitada pelo aplicador sem mutar entradas.

## Task 3 review notes

- Revisão local concluída: a integração valida a tabela antes do roller, delega seleção/aplicação aos módulos existentes e mantém no-op explícito.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 64 arquivos e 369 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: a tabela é validada antes do roller, a seleção é explícita e a aplicação usa o compositor plural sem duplicação.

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
