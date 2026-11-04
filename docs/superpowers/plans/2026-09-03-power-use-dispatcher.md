# Dispatcher discriminado de uso de poder — Implementation Plan

> Executar em TDD, adicionando uma camada fina sobre os adaptadores existentes.

**Objetivo:** permitir que uma superfície genérica execute ataques e salvamentos de poder sem duplicar lógica.

**Spec:** `docs/superpowers/specs/2026-09-03-power-use-dispatcher-design.md`

## Task 1: contrato e dispatch

**Criar:**

- `src/modules/power-uses/domain/execute-power-use.ts`
- `src/modules/power-uses/domain/execute-power-use.test.ts`

**TDD:** cobrir dispatch de ataque, dispatch de salvamento, kind inválido antes da rolagem e preservação da entrada; confirmar RED; implementar apenas o switch discriminado sobre os adaptadores atuais.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor `executePowerUse`, `PowerUseRequest` e `PowerUseResult`.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- ataque e salvamento usam uma entrada discriminada comum;
- nenhuma fórmula ou validação é duplicada;
- kind inválido não produz efeitos;
- contratos anteriores continuam passando;
- gates completos passam.
