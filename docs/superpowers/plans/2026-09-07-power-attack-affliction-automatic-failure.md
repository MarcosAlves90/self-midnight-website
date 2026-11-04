# Power Attack Affliction Automatic Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** transportar Absent Ability para o pós-hit de Affliction sem rolar
resistência, perder a distinção miss/hit ou inventar grau.

**Architecture:** API paralela no executor de ataque; preflight da ficha antes
do ataque, execução única do ataque e consumo de temporários somente depois de
hit automático.

**Spec:** `docs/superpowers/specs/2026-09-07-power-attack-affliction-automatic-failure-design.md`

## Global constraints

- Fonte normativa: PDF inglês, Cap. 3, p. 109; Cap. 6, pp. 149 e 246.
- O executor legado e `resolvePowerAfflictionAfterHit` não mudam nesta fatia.
- `automatic-failure` não cria `SavingThrowResolution`, grau ou condição.
- Ação do ataque já consumida não pode ser consumida novamente.

### Task 1: Provar o contrato com TDD

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] RED: testar hit com habilidade ausente, miss com habilidade ausente,
      hit elegível e export público.
- [x] GREEN: implementar API paralela sem alterar o executor legado.

### Task 2: Implementar o boundary de ataque

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] Preflightar `targetCharacter` com o salvamento derivado e a sessão.
- [x] Delegar ficha elegível/ausente ao caminho legado quando não há falha.
- [x] Para falha automática, rolar ataque uma vez, preservar miss e consumir
      temporários só depois de hit.
- [x] Retornar envelope sem resistência/aplicação no ramo automático.

### Task 3: Validar e documentar

- [x] Rodar foco, regressão de Affliction/ataque/consequências, suíte, typecheck,
      lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, README, mapa, gaps, backlog, tarefas e diário.
- [x] Commit/push e verificar `origin/main` preservada.

## Evidence

- TDD RED: 3 falhas antes do export; GREEN: foco/barrel 72 testes.
- Regressão power/combate/consequências: 78 arquivos, 899 testes.
- Suíte integral: 207 arquivos, 2.105 testes.
- Typecheck, lint, Prettier, build e diff check aprovados.
- O ataque é executado uma vez; miss não tenta resistência, hit automático
  consome temporários e não aplica estágio.
