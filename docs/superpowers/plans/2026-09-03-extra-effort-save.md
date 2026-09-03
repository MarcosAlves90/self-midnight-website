# Plan — salvamento adicional por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar request/result com o participante protegido e o salvamento em andamento.
- Escrever testes vermelhos para sucesso, falha, limite por turno, alvo divergente, participante ausente, request inválido e roller com erro.
- Implementar a composição com `resolveSavingThrow` e `applySessionEvent`, sem `EncounterState`.

## Task 2 — Expor o contrato

- Exportar operação e tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública sem consumo de ação.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
