# Power Multiattack Affliction Automatic Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** isolar falha automática de Absent Ability por alvo no multiattack de
Affliction, preservando ataque, sessão e schedules dos demais alvos.

**Architecture:** criar um low-level outcome de pós-hit reutilizável e um
wrapper paralelo multi-target que executa a ação/ataques uma vez e produz união
discriminada em `attacks[]`.

**Spec:** `docs/superpowers/specs/2026-09-07-power-multiattack-affliction-automatic-failure-design.md`

## Global constraints

- Fonte normativa: PDF inglês, Cap. 3, p. 109; Cap. 6, pp. 149 e 246.
- O executor multiattack legado não muda nesta fatia.
- Falha automática não cria resolução, grau, condição ou schedule de aplicação.
- Estado de um alvo não pode ser usado para mascarar o outcome de outro.

### Task 1: Provar o contrato com TDD

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.test.ts`
- Modify: `src/modules/power-uses/index.test.ts`

- [x] RED: dois alvos com um hit automático e um hit elegível, miss isolado e
      export público.
- [x] GREEN: implementar a união por alvo sem alterar o executor legado.

### Task 2: Implementar pós-hit e wrapper multi-target

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack-affliction.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-multiattack-affliction.ts`
- Modify: `src/modules/power-uses/index.ts`

- [x] Expor outcome de pós-hit sem consumir ação adicional.
- [x] Processar cada alvo com a sessão evoluída e sem re-rolar ataques.
- [x] Preservar schedules/concentração apenas no caminho resolvido.
- [x] Retornar dados explícitos de falha automática por alvo.

### Task 3: Validar e documentar

- [x] Rodar foco, regressão multiattack/Affliction/consequências, suíte,
      typecheck, lint, Prettier, build e diff check.
- [x] Atualizar Obsidian, README, mapa, gaps, backlog, tarefas e diário.
- [x] Commit/push e verificar `origin/main` preservada.

## Evidence

- TDD RED: 2 falhas de integração antes do low-level outcome; GREEN:
  foco/barrel 70 testes.
- Regressão power/combate/consequências: 78 arquivos, 902 testes.
- Suíte integral: 207 arquivos, 2.108 testes.
- Typecheck, lint, Prettier, build e diff check aprovados.
- `attacks[]` discrimina o outcome por alvo; a ação e os ataques não são
  repetidos e o estado evolui isoladamente na ordem dos alvos.
