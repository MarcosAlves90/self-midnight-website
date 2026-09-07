# Plano: Homing Weaken com Absent Ability por alvo

## Fatia

Adicionar o boundary de outcome ao retry Homing multi-alvo de Weaken,
transportando a ficha por alvo e preservando a fila existente.

## TDD — RED

1. Adicionar ao teste de Homing Weaken um retry com `targetCharacter` que não
   possui `VIG`/Fortitude.
2. Usar roller determinístico para provar que o ataque rola uma vez, mas o
   salvamento não é rolado.
3. Provar `automatic-failure`, `absentAbilities`, `lostPoints: 0`, ausência de
   trait e remoção apenas do alvo acertado.
4. Provar que o alvo elegível continua no caminho normal e que o miss mantém
   o alvo pendente.
5. Adicionar a expectativa do novo símbolo no teste do barrel público.

## Implementação — GREEN

1. Extrair helpers locais para preparar o retry e calcular a próxima fila,
   mantendo exatamente as validações e o orçamento existentes.
2. Validar `targetCharacter` nas entradas de fila sem rejeitar o campo quando
   ele está ausente.
3. Implementar `executeHomingMultiTargetPowerAttackWithWeakenOutcome` sobre o
   executor de outcome single-target.
4. Exportar executor e tipos no barrel.

## Refactor e verificação

- manter executor legado e novo boundary lado a lado;
- formatar somente arquivos da fatia;
- rodar foco Homing/Multiattack/Weaken/barrel;
- rodar typecheck, lint, suíte completa, build e `git diff --check`;
- atualizar Obsidian com regra do PDF, commit, validações e limites antes do
  push final.
