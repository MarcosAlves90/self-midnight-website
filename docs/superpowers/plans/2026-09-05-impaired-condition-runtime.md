# Plano — Runtime de `Impaired`

> SDD/TDD: executar cada etapa na ordem e manter o escopo limitado ao
> contrato da especificação.

- [x] 1. RED: adicionar testes do catálogo/predicado e da projeção em
      `collectTemporaryModifiers`, incluindo `Bound`, filtros e persistência.
- [x] 2. GREEN/REFACTOR: implementar o catálogo `Impaired` e a projeção central;
      executar testes focados e corrigir somente falhas desta fatia.
- [x] 3. Verificação: executar a suíte completa, typecheck, lint, build,
      Prettier e `git diff --check`; revisar o diff e registrar limites.
- [x] 4. Handoff: atualizar a base Obsidian com evidência, commit(s), hash
      publicado e próximos gaps; publicar em `origin/release/general`.
