# Plano: identidade temporal de ocorrências Homing

## TDD — RED

1. Adicionar teste unitário para o helper compartilhado.
2. Atualizar fixtures dos quatro constructors para esperar `id@dueTurnKey`.
3. Provar que o mesmo `id` lógico em turnos diferentes pode coexistir e que
   replacement/requeue do mesmo turno continua substituindo a ocorrência.

## Implementação — GREEN

1. Criar o helper puro de identidade temporal com validação de ID e turno.
2. Usá-lo nos constructors unitário, Damage, Affliction e Weaken.
3. Exportar o helper pelo barrel de `power-uses` somente se o contrato já
   exigir consumo externo; manter a mudança mínima.

## Refactor e verificação

- Não alterar validators legados nem a semântica de `occurrenceId` explícito.
- Rodar focos de schedules Homing, journal/encounter e o barrel.
- Rodar typecheck, lint, Prettier direcionado, suíte completa, build e diff
  check.
- Atualizar o Obsidian com regra do PDF, evidência, limites, commit e métrica.
