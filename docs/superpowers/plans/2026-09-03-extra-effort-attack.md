# Plan — ataque com bônus por esforço extra

## Task 1 — Especificar e implementar o domínio

- Criar request/result para composição de esforço extra e ataque.
- Escrever testes vermelhos para bônus aplicado, participante divergente, repetição por turno, falha de ação, roller e imutabilidade.
- Implementar a composição com `executeExtraEffortBonus` e `executeAttack` sem mutar requests.

## Task 2 — Expor o contrato

- Exportar operação e tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública para o modificador chegar à resolução.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
