# Plano — Record autorizado para decisões de reparo de Equipment

## Tarefa 1 — RED da composição

- Testar record para sucesso normal e jury-rig.
- Testar falha sem record, adjudicador não autorizado, metadata inválido e
  replay do record.

## Tarefa 2 — GREEN da ponte

- Implementar `createAuthorizedEquipmentRepairLifecycleRecord`.
- Reutilizar authorization/journal de Equipment e preservar o envelope.
- Não validar catálogo nem claims neste boundary.

## Tarefa 3 — Gate e documentação

- Rodar foco, regressão, typecheck, lint, Prettier, diff check e build.
- Atualizar Obsidian com a distinção regra/inferência e o commit.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando uma decisão de reparo bem-sucedida puder virar record autorizado e
replayável, enquanto falha continuar sem record e sem efeitos externos.
