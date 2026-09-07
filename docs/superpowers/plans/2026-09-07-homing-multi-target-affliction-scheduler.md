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

- [x] Criar request multi-alvo de Aflição com ator Bob e alvo Alice.
- [x] Cobrir retry em ação livre e callback `(request, targetId)`.
- [x] Cobrir resistência, estágio aplicado e encadeamento da sessão.

## Task 2: Adapter

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`

- [x] Adicionar tipo de entrada `{ request, targetId }`.
- [x] Validar participante, ator, alvo pendente, turno e callback.
- [x] Executar cada entrada em ordem, encadeando encounter/session.
- [x] Expor resultados sem persistir a fila.

## Task 3: API e gates

- [x] Exportar o tipo pelo barrel de encounter-session-state.
- [x] Rodar foco, regressão, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, fechar plano, commitar e publicar.
- [ ] Reabrir a próxima família de scheduler.

## Resultado

- Implementação: `4493ced` (`feat: schedule multi-target homing affliction retries`).
- Publicação: `origin/release/general`; `origin/main` não foi alterada.
- Gates: foco 39/39, regressão 198/1.987, typecheck, lint, Prettier, build e
  `git diff --check` aprovados.
- Conhecimento: [[_Pesquisa - Homing Multi-target Affliction Scheduler]] registra
  a evidência do PDF, o contrato, os limites e a próxima investigação.
