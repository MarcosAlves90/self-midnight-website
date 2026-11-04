# Plano — Reparo improvisado de Equipment e expiração de cena

## Tarefa 1 — RED do estado temporário

- Criar testes para jury-rig de dano, projeção operacional e preservação das
  contagens brutas.
- Cobrir expiração de cena, retry idempotente, repetição proibida, reparo
  completo, replay, Device e dados inválidos.
- Executar foco e confirmar ausência dos eventos/getters.

## Tarefa 2 — GREEN no ledger/journal

- Adicionar estado temporário e eventos de jury-rig/scene-end.
- Expor getters brutos e efetivos sem apagar dano persistente.
- Reutilizar evidência de Technology e manter autorização/journal compatíveis.
- Reexecutar foco, journal e autorização.

## Tarefa 3 — Gate e publicação

- Rodar regressão, typecheck, lint, Prettier, `git diff --check` e build.
- Atualizar Obsidian com Cap. 7, pp. 128/213, métrica e limites.
- Fazer commit/push em `origin/release/general`; conferir `origin/main`.

## Critério de parada

Parar quando a restauração temporária for explícita e expirar por evento de
cena, sem acoplamento ao runtime de sessão. Não adicionar timer ou UI implícita.
