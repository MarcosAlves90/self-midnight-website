# Plano: Scheduler de Homing Weaken com outcome

## Fatia

Conectar o scheduler/replay local de Homing Weaken ao boundary
`automatic-failure` por alvo, preservando o envelope e os campos legados.

## TDD — RED

1. Adicionar fixture de request persistido com `targetCharacter` e sessão com
   Fortitude ausente.
2. Esperar `homingMultiTargetWeakenOutcomes[0]` automático, nenhum item no
   array legado e nenhum trait/perda.
3. Provar que o roller recebe uma chamada para o ataque e nenhuma para a
   resistência.
4. Manter os testes de miss, rank, budget e agrupamento existentes como
   regressão.

## Implementação — GREEN

1. Importar o executor outcome-aware e seu tipo no avanço de turno.
2. Adicionar o array discriminado ao contrato de retorno.
3. Atualizar a execução/requeue do grupo Weaken como o caminho já usado por
   Affliction.
4. Preservar o array legado somente para `resolved`.

## Refactor e verificação

- não alterar o schema dos schedules nem dos eventos;
- formatar arquivos da fatia;
- rodar foco de avanço/scheduler/Weaken/barrel;
- rodar typecheck, lint, suíte completa, build e diff check;
- atualizar Obsidian com evidências, commit, métrica e limites antes do push.
