# SDD ledger — routine skill check

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Operação determinística | pending |
| 2 | API pública | pending |
| 3 | Revisão, documentação e gates | pending |

## Decision log

- Rotina é uma API explícita; o motor não tenta decidir se uma cena é segura ou sem pressão.
- O valor 10 é passado pelo mesmo caminho de resolução para manter validação, explicação e graus consistentes.
- A escolha de rolar quando a rotina não basta permanece do lado do chamador.
