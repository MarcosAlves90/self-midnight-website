# SDD ledger — skill resolution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Adaptador de domínio | pending |
| 2 | API pública | pending |
| 3 | Revisão, documentação e gates | pending |

## Decision log

- O adaptador preserva `skillId`, mas não deriva bônus: valores calculados dependem do personagem e devem ser fornecidos como modificadores explícitos.
- O alvo continua genérico (`cd` ou `defesa`) para permitir testes contra CD fixa e testes opostos sem duplicar o resolvedor.
- A fatia não aplica estado de sessão nem persiste log.
