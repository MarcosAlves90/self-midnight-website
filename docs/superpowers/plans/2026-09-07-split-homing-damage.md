# Split + Homing + Damage Implementation Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** permitir retries de Homing para misses de Split + Dano sem perder
o rank reduzido da parcela.

**Architecture:** estender o request unitário com `damageRank` e reutilizar
a fila multi-alvo de Dano já existente.

**Spec:** `docs/superpowers/specs/2026-09-07-split-homing-damage-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra; composição agregada é inferência
  explícita do produto.
- `origin/main` permanece intocada; publicar em `origin/release/general`.
- Não implementar scheduler global, storage/replay, autorização ou UI nesta
  fatia.
- Escrever testes RED antes do executor novo.

## Task 1: RED da composição

**File:** `src/modules/power-uses/domain/execute-power-attack-split-damage.test.ts`

- [x] Adicionar poder ranged com Split + Homing e duas parcelas.
- [x] Cobrir dois misses, fila, orçamento e `damageRank` `[2, 3]`.
- [x] Cobrir retry hit com ação livre, CD reduzida e remoção.
- [x] Cobrir retry miss mantendo a parcela e consumindo uma tentativa.
- [x] Cobrir contexto, personagem e Secondary Damage no request.

## Task 2: Rank efetivo unitário

**Files:** executor unitário de Dano e fila multi-alvo existente.

- [x] Validar `damageRank` opcional como inteiro não negativo até o rank do
      poder.
- [x] Usar `damageRank` para Impervious, CD, consequência e Secondary.
- [x] Preservar `damageRank` durante clone e retry da fila.

## Task 3: Integração e API

**Files:** wrapper Split, barrel e testes públicos.

- [x] Remover a rejeição de Homing e converter somente misses.
- [x] Transportar rank da parcela, contexto de ação e alvo.
- [x] Reutilizar `createPowerHomingMultiTargetDamageResistanceRequest`.
- [x] Validar foco GREEN e regressão dos wrappers existentes.

## Task 4: Gates e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, Prettier, build e diff
      check.
- [x] Atualizar Obsidian: pesquisa, índice, mapa, gaps, backlog, tarefas,
      README e diário.
- [x] Marcar o plano, commitar e publicar; conferir `origin/main` e árvore
      limpa.
- [x] Reabrir o backlog para a próxima composição ou scheduler local.

## Fechamento

- Implementação publicada em `89631af`.
- Obsidian atualizado com a pesquisa, evidências do PDF, cobertura, riscos e
  próxima decisão.
- Próxima decisão: outra composição explícita ou contrato de scheduler local.
