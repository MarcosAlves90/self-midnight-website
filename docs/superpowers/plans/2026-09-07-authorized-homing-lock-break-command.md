# Plano: command autorizado de quebra de lock Homing

## TDD — RED

1. Testar que uma observação autorizada produz um evento `break-homing-locks`
   aplicável e preserva `observerId`, razão e ocorrências.
2. Testar que observação não autorizada falha antes de produzir evento.
3. Testar cópia defensiva e equivalência entre command + reducer e aplicação
   direta do evento.

## Implementação — GREEN

1. Adicionar factory pura no boundary de encontro.
2. Reutilizar a factory em `applyAuthorizedHomingLockBreak`.
3. Exportar o command pelo barrel de `encounter-state`.

## Refactor e verificação

- Manter token/Firebase fora do domínio e não alterar o reducer.
- Rodar foco de autorização, estado e journal.
- Rodar typecheck, lint, Prettier direcionado, suíte completa, build e diff
  check.
- Atualizar Obsidian com regra do PDF, evidência, commit, métrica e limites.
