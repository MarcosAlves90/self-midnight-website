# SDD ledger — character opposed skills

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Adaptador contextual | pending |
| 2 | API pública | pending |
| 3 | Revisão, documentação e gates | pending |

## Decision log

- O adaptador recebe perícias já selecionadas em vez de carregar fichas, mantendo o domínio puro e evitando acoplamento ao repositório.
- Os rótulos dos lados são explícitos para que a oposição entre Enganação/Intuição, Furtividade/Percepção ou outras combinações permaneça auditável.
- A decisão de vencedor, incluindo empate, pertence exclusivamente a `resolveOpposedCheck`.
