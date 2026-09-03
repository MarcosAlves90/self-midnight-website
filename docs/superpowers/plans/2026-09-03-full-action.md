# Plano — ação completa no encontro

## Task 1 — Especificar e implementar o agregado

- Adicionar `full` ao tipo/validação de ações de turno.
- Escrever testes para consumo conjunto, saldo ausente, imutabilidade e compatibilidade com ações existentes.
- Implementar decremento atômico de padrão e movimento.

## Task 2 — Cobrir a fronteira pública

- Adicionar regressão no módulo `combat-actions` para `consumeEncounterAction`.
- Confirmar que executores de ataque/salvamento aceitam ação completa.

## Task 3 — Verificar e registrar

- Rodar testes focados, suíte completa, typecheck, lint, build e `git diff --check`.
- Atualizar o vault Obsidian e fechar o ledger SDD.
- Publicar somente em `origin/release/general`.
