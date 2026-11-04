# Plano — Autorização da adjudicação de Equipment

## Tarefa 1 — RED do boundary de adjudicação

- Criar testes com eventos `damaged` e `restore-equipment`, adjudicadores
  autorizados/não autorizados e metadata de record.
- Verificar clone defensivo, recusa sem efeito colateral, allowlist vazia,
  ID vazio, evento inválido, Device e composição de record.
- Executar o foco e confirmar falhas pela ausência da API.

## Tarefa 2 — GREEN do boundary puro

- Exportar `EquipmentLifecycleAuthorization` e
  `EquipmentLifecycleAdjudication`.
- Tornar a validação de evento reutilizável pelo boundary de autorização.
- Implementar factory autorizada e composição com o journal, sem Firebase.
- Reexecutar foco e confirmar todos os cenários.

## Tarefa 3 — Gate e publicação

- Rodar suíte completa, typecheck, lint, Prettier, `git diff --check` e build.
- Atualizar a base Obsidian com fonte, evidência, limites e hash.
- Fazer commit e push em `origin/release/general`; confirmar `origin/main`.

## Critério de parada

Parar quando o caller puro exigir adjudicador autorizado e os records puderem
ser criados por composição. Não criar adapter de identidade sem claim/role
contratado.
