# SDD ledger — opposed checks

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Resolvedor de oposição | complete |
| 2 | API pública/regressão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A ordem `first`/`second` é parte do contrato e define o lado favorecido no desempate 1–10.
- O empate é calculado por total, depois pelo total de modificadores, e só então por uma rolagem adicional.
- Cada resultado é resolvido contra o total do oponente; a seleção do vencedor não deriva de `outcome` individual, pois um natural 20 pode alterar esse campo.

## Task 3 review notes

- Revisão local concluída: o cálculo do vencedor compara totais e bônus explicitamente; a rolagem de desempate só ocorre no empate completo.
- As notas Obsidian de perícias, combate e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/check-resolution`: 25 testes passaram.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 70 arquivos e 427 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
