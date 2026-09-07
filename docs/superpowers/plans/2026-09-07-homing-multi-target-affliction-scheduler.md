# Local Homing Multi-target Affliction Scheduler Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** disparar uma tentativa da fila multi-alvo de Homing + Aflição no
scheduler de turnos existente.

**Architecture:** adicionar o envelope `{ request, targetId }` a
`advanceEncounterTurn`, reutilizando o executor multi-alvo de Aflição.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-affliction-scheduler-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra.
- `origin/main` permanece intocada.
- Não implementar Weaken multi-alvo, persistência/replay ou UI.
- Escrever o teste RED antes do adapter.

## Task 1: RED

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

- [ ] Criar request multi-alvo de Aflição com ator Bob e alvo Alice.
- [ ] Cobrir retry em ação livre e callback `(request, targetId)`.
- [ ] Cobrir resistência, estágio aplicado e encadeamento da sessão.

## Task 2: Adapter

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`

- [ ] Adicionar tipo de entrada `{ request, targetId }`.
- [ ] Validar participante, ator, alvo pendente, turno e callback.
- [ ] Executar cada entrada em ordem, encadeando encounter/session.
- [ ] Expor resultados sem persistir a fila.

## Task 3: API e gates

- [ ] Exportar o tipo pelo barrel de encounter-session-state.
- [ ] Rodar foco, regressão, typecheck, lint, Prettier, build e diff check.
- [ ] Atualizar Obsidian, fechar plano, commitar e publicar.
- [ ] Reabrir a próxima família de scheduler.
