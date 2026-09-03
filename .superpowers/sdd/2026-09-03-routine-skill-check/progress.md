# SDD ledger — routine skill check

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Operação determinística | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- Rotina é uma API explícita; o motor não tenta decidir se uma cena é segura ou sem pressão.
- O valor 10 é passado pelo mesmo caminho de resolução para manter validação, explicação e graus consistentes.
- A escolha de rolar quando a rotina não basta permanece do lado do chamador.

## Task 3 review notes

- Revisão local concluída: a rotina delega a validação e a fórmula ao adaptador normal com d20 fixo em 10, sem randomizar nem decidir contexto.
- As notas Obsidian de perícias e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/skill-resolution`: 23 testes passaram.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 70 arquivos e 421 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
