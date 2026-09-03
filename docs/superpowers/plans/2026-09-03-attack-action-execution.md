# Execução de ataque no encontro — Implementation Plan

> Executar em TDD, compondo domínios sem transferir estado para o resolvedor.

**Objetivo:** consumir o orçamento do encontro ao executar um ataque válido.

**Spec:** `docs/superpowers/specs/2026-09-03-attack-action-execution-design.md`

## Task 1: orquestrador puro

**Criar:**

- `src/modules/combat-actions/domain/execute-attack.ts`
- `src/modules/combat-actions/domain/execute-attack.test.ts`

**TDD:** cobrir hit/miss, ação explícita, atacante ativo, encontro iniciado, saldo esgotado, erro de resolução sem consumo, roller único e imutabilidade; confirmar RED; implementar composição; confirmar GREEN e typecheck.

## Task 2: API pública

**Criar:**

- `src/modules/combat-actions/index.ts`
- `src/modules/combat-actions/index.test.ts`

Expor `executeAttack` e os contratos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- ataque válido consome exatamente uma ação do ativo;
- miss também consome a ação, e falha de validação não consome;
- encontro e resolução continuam módulos independentes;
- consequências de acerto permanecem como gap explícito.
