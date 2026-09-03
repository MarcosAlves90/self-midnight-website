# SDD ledger — natural results

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Regra no núcleo | complete |
| 2 | Contrato público/regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A regra de 1 natural é limitada a ataques; perícias, salvamentos e defesas seguem o total contra o alvo.
- O grau mantém a representação assinada legada: uma falha de até cinco pontos é promovida explicitamente a primeiro grau de sucesso; falhas maiores sobem um grau e permanecem falhas quando aplicável.
- Ameaça de crítico é metadado; confirmação, escolha e consequência ficam em fatias futuras.

## Task 3 review notes

- Revisão local concluída: o resultado natural é calculado no núcleo, adaptadores de combate apenas o propagam e consequências não são aplicadas implicitamente.
- A alteração experimental do cálculo global de grau foi revertida após regressão; tabelas existentes de Aflição/consequências permanecem compatíveis.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/check-resolution src/modules/combat-resolution src/modules/combat-consequences src/modules/power-uses`: 132 testes passaram após a correção.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 70 arquivos e 417 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
