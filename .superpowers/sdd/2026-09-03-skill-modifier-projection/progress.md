# SDD ledger — skill modifier projection

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Projeção compartilhada | pending |
| 2 | Integração do cartão | pending |
| 3 | Revisão, documentação e gates | pending |

## Decision log

- A projeção reutiliza a mesma semântica já usada pelo resolvedor contextual: atributo + graduações + outros, omitindo `Outros` quando zero.
- O cartão não possui alvo; por isso continua usando `rollDice` apenas como apresentação informativa.
- Dados inválidos não devem escapar como exceção de evento da UI; a rolagem é ignorada até a ficha ser corrigida.
