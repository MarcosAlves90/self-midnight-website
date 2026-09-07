# Plano — Aplicação da decisão de reparo no ledger de Equipment

## Tarefa 1 — RED do boundary

- Testar aplicação de reparo normal e jury-rigged em estados danificados.
- Testar `no-event` sem chamar/mutar o reducer e preservar referência.
- Cobrir lost/destroyed/Device por delegação às guardas existentes.

## Tarefa 2 — GREEN da aplicação

- Implementar `applyEquipmentRepairLifecycleDecision` como wrapper puro.
- Reutilizar `applyEquipmentLifecycleEvent` e seus tipos/resultados.
- Não duplicar validação ou introduzir persistência/autorização.

## Tarefa 3 — Gate e documentação

- Rodar foco, regressão, typecheck, lint, Prettier, diff check e build.
- Atualizar Obsidian com a aplicação e seus limites.
- Publicar em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar quando uma decisão bem-sucedida puder alcançar o ledger por uma função
nomeada, enquanto falha permanecer sem mutação e as guardas continuarem em uma
única implementação.
