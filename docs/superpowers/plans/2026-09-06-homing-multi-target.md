# Homing em Multiattack e Split — Plano de Implementação

> Executar com TDD. Marcar uma tarefa somente depois de observar a evidência.

**Objetivo:** substituir a rejeição indevida de `Homing` nos executores base
de `Multiattack` e `Split` por uma fila serializável, limitada e executável.

**Especificação:**
`docs/superpowers/specs/2026-09-06-homing-multi-target-design.md`

## Tarefa 1: RED nos dois executores

**Arquivos:**

- Modificar: `src/modules/power-uses/domain/execute-power-attack-multiattack.test.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack-split.test.ts`

- [x] Trocar os testes de rejeição por expectativas de fila e adicionar os
      casos de misses independentes.
- [x] Adicionar retry com seleção explícita, orçamento global, ação livre,
      hit removendo alvo e miss mantendo alvo.
- [x] Provar rank efetivo reduzido no pedido de `Split`.
- [x] Rodar foco e observar RED pela ausência do contrato; GREEN passou com 24
      testes focados.

## Tarefa 2: contrato compartilhado e executor de retry

**Arquivos:**

- Criar: `src/modules/power-uses/domain/execute-power-attack-homing-multi-target.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack.ts`

- [x] Extrair a validação reutilizável do pedido de ataque.
- [x] Criar request/result da fila multi-alvo e construtor por misses.
- [x] Implementar a seleção de um alvo por rodada via ação livre.
- [x] Preservar lock, turno, ator, alcance e limite de tentativas.

## Tarefa 3: integrar Multiattack e Split

**Arquivos:**

- Modificar: `src/modules/power-uses/domain/execute-power-attack-multiattack.ts`
- Modificar: `src/modules/power-uses/domain/execute-power-attack-split.ts`
- Modificar: `src/modules/power-uses/index.ts`

- [x] Remover somente a rejeição de `Homing` dos dois executores base.
- [x] Publicar a fila uma vez por uso, sem alterar misses, roller ou ação
      inicial.
- [x] Preservar rank integral/parcelado nas entradas da fila.
- [x] Exportar o contrato e o executor público.

## Tarefa 4: gates, documentação e publicação

- [x] Rodar foco, regressão completa, typecheck, lint, Prettier, build e diff
      check: foco 24 testes; regressão 198 arquivos/1.956 testes; todos os
      gates aprovados; lint mantém quatro avisos legados.
- [x] Atualizar Obsidian com regra, inferência, limites, hash e métricas em
      `[[_Pesquisa - Homing Multiattack Split]]`, mapa, gaps, backlog e
      tarefas; o espaço foi atualizado sem alterar a fonte primária.
- [x] Commitar e publicar em `origin/release/general` no commit `3c29a29`;
      `origin/main` permanece intocada.
- [x] Reabrir o backlog: a próxima investigação deve escolher outro produtor
      explícito ou definir consumo idempotente/reconciliação da fila.
