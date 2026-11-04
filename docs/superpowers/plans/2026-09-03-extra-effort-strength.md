# Plan — força por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar request/result para graduação atual, graduação efetiva e expiração.
- Escrever testes vermelhos para aumento, força negativa, valor inválido, repetição por turno, participante ausente e imutabilidade.
- Implementar a composição com `applySessionEvent`.

## Task 2 — Expor o contrato

- Exportar operação e tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública para a graduação aumentada.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
