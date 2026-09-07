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

- [ ] Adicionar poder ranged com Split + Homing e duas parcelas.
- [ ] Cobrir dois misses, fila, orçamento e `damageRank` `[2, 3]`.
- [ ] Cobrir retry hit com ação livre, CD reduzida e remoção.
- [ ] Cobrir retry miss mantendo a parcela e consumindo uma tentativa.
- [ ] Cobrir contexto, personagem e Secondary Damage no request.

## Task 2: Rank efetivo unitário

**Files:** executor unitário de Dano e fila multi-alvo existente.

- [ ] Validar `damageRank` opcional como inteiro não negativo até o rank do
      poder.
- [ ] Usar `damageRank` para Impervious, CD, consequência e Secondary.
- [ ] Preservar `damageRank` durante clone e retry da fila.

## Task 3: Integração e API

**Files:** wrapper Split, barrel e testes públicos.

- [ ] Remover a rejeição de Homing e converter somente misses.
- [ ] Transportar rank da parcela, contexto de ação e alvo.
- [ ] Reutilizar `createPowerHomingMultiTargetDamageResistanceRequest`.
- [ ] Validar foco GREEN e regressão dos wrappers existentes.

## Task 4: Gates e publicação

- [ ] Rodar testes focados, regressão, typecheck, lint, Prettier, build e diff
      check.
- [ ] Atualizar Obsidian: pesquisa, índice, mapa, gaps, backlog, tarefas,
      README e diário.
- [ ] Marcar o plano, commitar e publicar; conferir `origin/main` e árvore
      limpa.
- [ ] Reabrir o backlog para a próxima composição ou scheduler local.
