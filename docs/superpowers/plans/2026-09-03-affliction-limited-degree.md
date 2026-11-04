# Plano: Grau Limitado em Aflição

**Spec:** `docs/superpowers/specs/2026-09-03-affliction-limited-degree-design.md`

## Tarefas

- [x] Escrever testes vermelhos para uma aplicação, duas aplicações por
      graduação e escopo incompatível.
- [x] Centralizar contagem de aplicações por escopo e graduação do modificador,
      reutilizando-a em `Condição Extra`.
- [x] Limitar os estágios derivados e refletir o teto na UI de opções específicas.
- [ ] Rodar gates completos, atualizar o ledger SDD e as notas Obsidian.

## Critérios de aceite

- Uma aplicação de `grau-limitado` seleciona no máximo o grau 2.
- Duas aplicações selecionam no máximo o grau 1.
- Grau 2 em uma única instância conta como duas aplicações.
- Um modificador com escopo diferente não reduz o teto da Aflição.
- Sem o modificador, os três graus e o comportamento anterior permanecem.
