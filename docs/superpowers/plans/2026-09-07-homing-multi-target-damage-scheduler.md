# Local Homing Multi-target Damage Scheduler Plan

> Executar com RED/GREEN e publicar apenas em `origin/release/general`.

**Goal:** disparar uma tentativa da fila multi-alvo de Homing + Dano no
scheduler de turnos existente.

**Architecture:** adicionar um envelope de agendamento `{ request, targetId }`
a `advanceEncounterTurn`, reutilizando o executor multi-alvo.

**Spec:** `docs/superpowers/specs/2026-09-07-homing-multi-target-damage-scheduler-design.md`

## Constraints

- Reabrir o PDF inglês antes da regra.
- `origin/main` permanece intocada.
- Não implementar persistência/replay, Affliction/Weaken multi-alvo ou UI.
- Escrever testes RED antes do adapter.

## Task 1: RED

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`

- [x] Criar fila multi-alvo de Dano com ator Bob e alvo Alice.
- [x] Cobrir execução no próximo turno com ação livre e callback `(request, targetId)`.
- [x] Cobrir encadeamento de resistência/consequência e fila restante.

## Task 2: Adapter

**File:** `src/modules/encounter-session-state/domain/advance-encounter-turn.ts`

- [x] Adicionar tipo de entrada `{ request, targetId }`.
- [x] Validar participante, ator, alvo pendente, turno e callback.
- [x] Executar cada entrada em ordem, encadeando encounter/session.
- [x] Expor resultados sem persistir a fila.

## Task 3: API e gates

- [x] Exportar tipos pelo barrel de encounter-session-state.
- [x] Rodar foco, regressão, typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, fechar plano, commitar e publicar.
- [ ] Reabrir a próxima família de scheduler.

## Resultado

- Implementação: `248b90c` (`feat: schedule multi-target homing damage retries`).
- Publicação: `origin/release/general`; `origin/main` não foi alterada.
- Gates: foco 38/38, regressão 198/1.986, typecheck, lint, Prettier, build e
  `git diff --check` aprovados.
- Conhecimento: [[_Pesquisa - Homing Multi-target Damage Scheduler]] registra a
  evidência do PDF, o contrato, os limites e a próxima investigação.
