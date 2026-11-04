# Plano — Journal do ciclo de vida de Equipment

## Tarefa 1 — RED do contrato de journal

- Criar `equipment-lifecycle-journal.test.ts` com records de dano, restauração
  e catálogo Equipment/Device.
- Verificar ordenação, replay e round-trip JSON.
- Verificar imutabilidade do journal e do estado inicial.
- Verificar append, retry equivalente, conflito, duplicidade, versão inválida,
  catálogo ausente e Device.
- Executar o foco e confirmar falhas por ausência das APIs.

## Tarefa 2 — GREEN do domínio

- Implementar tipos, metadados, journal versionado e helpers de validação.
- Reutilizar `applyEquipmentLifecycleEvent` para replay, sem duplicar regras de
  condição, restauração ou catálogo.
- Exportar a API pelo índice de `equipment-lifecycle`.
- Reexecutar foco e confirmar todos os cenários.

## Tarefa 3 — Gate de regressão

- Rodar suíte completa, typecheck, lint, Prettier, `git diff --check` e build.
- Atualizar a nota Obsidian, índice, mapa, gap, backlog e tarefas com evidência
  do commit e limites mantidos.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar esta fatia quando o journal puro estiver validado e publicado. Não
implementar caller, autorização ou adapter por inferência.
