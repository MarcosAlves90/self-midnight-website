# Plan — façanha de poder por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar request/result para alternativa, efeito e expiração.
- Escrever testes vermelhos para alternativa válida, efeito permanente, alternativa ausente, efeito ausente, repetição por turno e imutabilidade.
- Implementar a busca na lista declarada e a composição com `getPowerEffectProfile` e `applySessionEvent`.

## Task 2 — Expor o contrato

- Exportar operação e tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública para uma façanha de efeito alternativo.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
