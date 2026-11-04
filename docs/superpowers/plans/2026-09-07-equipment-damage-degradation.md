# Plano — Degradação de Equipment por dano

## Tarefa 1 — RED do evento de dano

- Adicionar tipos e testes para `EquipmentDamageState` e
  `damage-equipment` antes da implementação.
- Cobrir perda de Feature, penalidade circunstancial, acumulação, clone
  defensivo, restauração, estado legado, lost/destroyed, Device e inputs
  inválidos.
- Executar foco e confirmar falha pela ausência do evento/API.

## Tarefa 2 — GREEN no ledger existente

- Estender o evento e a entrada sem quebrar records antigos.
- Validar contagens e aplicar uma unidade por evento, preservando imutabilidade.
- Exportar leitura da degradação e reutilizar o journal/authorization existentes.
- Reexecutar foco, journal e autorização.

## Tarefa 3 — Gate e publicação

- Rodar regressão, typecheck, lint, Prettier, `git diff --check` e build.
- Atualizar Obsidian com fonte, evidência, métrica e próxima fatia de reparo.
- Fazer commit/push em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando a consequência de dano estiver modelada e testada. Não avançar
para Technology/jury-rigged repair sem um contrato próprio de resolução.
