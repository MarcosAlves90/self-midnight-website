# Plano — Composição de `Exhausted`

> SDD/TDD: reutilizar os catálogos de fadiga no movimento e nos checks,
> mantendo recuperação e transição temporal fora do escopo.

- [x] 1. RED: adicionar testes dos catálogos, predicados, barrel e projeções
     de movimento/check para `Fatigued` e `Exhausted`.
- [x] 2. GREEN/REFACTOR: centralizar os IDs de fadiga e projetar
     `Exhausted` como `Impaired` sem quebrar `Disabled`.
- [x] 3. Verificação: executar suíte focada, regressão completa, typecheck,
     lint, build, Prettier direcionado e `git diff --check`.
- [x] 4. Handoff: atualizar Obsidian, fechar este plano e publicar em
     `origin/release/general` sem tocar `origin/main`.
