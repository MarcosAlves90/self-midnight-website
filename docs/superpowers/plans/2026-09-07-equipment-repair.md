# Plano — Reparo normal de Equipment por Technology

## Tarefa 1 — RED do evento de reparo

- Criar testes para reparar um item com perda de Feature e penalidade
  circunstancial acumuladas.
- Verificar remoção imutável, item intacto, lost/destroyed, Device e evidência
  de Technology success.
- Executar foco e confirmar falhas pelo evento/API ausente.

## Tarefa 2 — GREEN no ledger e journal

- Adicionar `repair-equipment` com evidência mínima de check bem-sucedido.
- Validar `TECNOLOGIA`, `success` e `technology-check` sem importar o resolver.
- Remover somente degradação `damaged`; manter reposição separada.
- Reexecutar foco, journal e autorização.

## Tarefa 3 — Gate e publicação

- Rodar regressão, typecheck, lint, Prettier, `git diff --check` e build.
- Atualizar Obsidian com Cap. 7 p. 213, métrica, testes e limites.
- Fazer commit/push em `origin/release/general` e conferir `origin/main`.

## Critério de parada

Parar com reparo normal determinístico. Não adicionar jury-rigged nem timer sem
um contrato explícito de duração e expiração.
