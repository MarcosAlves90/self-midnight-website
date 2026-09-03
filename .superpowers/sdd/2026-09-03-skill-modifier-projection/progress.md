# SDD ledger — skill modifier projection

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Projeção compartilhada | complete |
| 2 | Integração do cartão | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A projeção reutiliza a mesma semântica já usada pelo resolvedor contextual: atributo + graduações + outros, omitindo `Outros` quando zero.
- O cartão não possui alvo; por isso continua usando `rollDice` apenas como apresentação informativa.
- Dados inválidos não devem escapar como exceção de evento da UI; a rolagem é ignorada até a ficha ser corrigida.

## Task 3 review notes

- Revisão local concluída: o cartão usa a projeção compartilhada para total e rolagem, enquanto o alvo continua fora do fluxo informativo.
- As notas Obsidian de perícias e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/skill-resolution`: 19 testes focados passaram.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 70 arquivos e 411 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
