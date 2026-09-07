# Local Homing Multi-target Weaken Scheduler Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** disparar uma tentativa da fila multi-alvo de Homing + Enfraquecer no
scheduler de turnos existente sem perder `effectRank` por alvo.

**Architecture:** adicionar o envelope `{ request, targetId }` a
`advanceEncounterTurn`, reutilizando o executor multi-alvo de Weaken.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-weaken-scheduler-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra.
- `origin/main` permanece intocada.
- Não implementar persistência/replay ou UI.
- Progressive Weaken continua no scheduler de manutenção existente.
- Escrever o teste RED antes do adapter.

## Task 1: RED

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

- [x] Criar request multi-alvo de Weaken com `effectRank` explícito.
- [x] Cobrir retry em ação livre e callback `(request, targetId)`.
- [x] Cobrir resistência, ledger de Weaken e encadeamento da sessão.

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

- Implementação: `24b9431` (`feat: schedule multi-target homing weaken retries`).
- Publicação: `origin/release/general`; `origin/main` não foi alterada.
- Gates: foco 40/40, regressão 198/1.988, typecheck, lint, Prettier, build e
  `git diff --check` aprovados.
- Conhecimento: [[_Pesquisa - Homing Multi-target Weaken Scheduler]] registra
  a evidência do PDF, o contrato, os limites e a próxima investigação.
