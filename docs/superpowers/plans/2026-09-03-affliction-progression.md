# Plano — progressão não cumulativa de Aflição

## Task 1 — Especificar a regra

- Adicionar testes vermelhos para substituição por grau maior, bloqueio de downgrade e eventos ordenados.
- Preservar o comportamento de tabelas sem `source`.

## Task 2 — Implementar a transição

- Selecionar condições relacionadas por alvo e `source`.
- Remover estágios antigos antes de aplicar o novo quando houver progressão.
- Expor todos os eventos sem duplicar a validação de sessão.

## Task 3 — Verificar e registrar

- Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e `git diff --check`.
- Atualizar o vault Obsidian e fechar o ledger SDD.
- Publicar somente em `origin/release/general`.
