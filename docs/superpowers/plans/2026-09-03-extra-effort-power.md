# Plan — benefício de poder por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar o request/result discriminado para poder, efeito e expiração.
- Escrever testes vermelhos para aumento, não mutação, efeito permanente, efeito ausente e repetição por turno.
- Implementar a composição com `getPowerEffectProfile` e `applySessionEvent`.

## Task 2 — Expor o contrato

- Exportar a operação e os tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública com um perfil de efeito elevado.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
