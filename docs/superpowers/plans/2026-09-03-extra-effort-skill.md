# Plano — perícia com bônus por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar o contrato de composição entre `bonus` e `CharacterSkillCheckRequest`.
- Escrever testes para bônus aplicado, divergência de participante, repetição, erro do roller e imutabilidade.
- Implementar reutilizando `executeExtraEffortBonus` e `resolveCharacterSkillCheck`.

## Task 2 — Expor o contrato

- Exportar a operação e seus tipos no barrel público.
- Adicionar regressão pública para importação e resolução.

## Task 3 — Verificar e registrar

- Rodar teste focado, suíte completa, typecheck, lint, build e `git diff --check`.
- Atualizar o vault Obsidian e fechar o ledger SDD.
- Publicar somente em `origin/release/general`.
