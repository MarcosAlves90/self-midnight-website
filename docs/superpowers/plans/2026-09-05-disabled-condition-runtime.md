# Plano — Runtime genérico de `Disabled`

> SDD/TDD: projetar a penalidade genérica de –5 no coletor único, com
> precedência explícita sobre `Impaired` e sem inferir variantes nomeadas.

- [x] 1. RED: adicionar testes do catálogo/predicado, barrel, penalidade
     genérica, precedência e consulta com `source`.
- [x] 2. GREEN/REFACTOR: integrar `disabled` ao catálogo central e ao coletor
     de modifiers sem mutar o ledger.
- [x] 3. Verificação: executar suíte focada, regressão completa, typecheck,
     lint, build, Prettier direcionado e `git diff --check`.
- [x] 4. Handoff: atualizar Obsidian, fechar este plano e publicar em
     `origin/release/general` sem tocar `origin/main`.
