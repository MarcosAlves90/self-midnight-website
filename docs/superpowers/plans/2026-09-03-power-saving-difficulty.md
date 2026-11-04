# CD de salvamento derivada do poder — Implementation Plan

> Executar em TDD, usando o perfil efetivo já centralizado e mantendo compatibilidade com requests explícitas.

**Objetivo:** eliminar a CD manual obrigatória de salvamentos de poderes sem quebrar chamadas existentes.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-difficulty-design.md`

## Task 1: derivação e integração

**Modificar/criar:**

- `src/modules/power-uses/domain/power-saving-difficulty.ts`
- `src/modules/power-uses/domain/power-saving-difficulty.test.ts`
- `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

**TDD:** cobrir rank efetivo, padrão/override de rótulo, rank inválido, CD derivada na execução, override explícito e imutabilidade.

## Task 2: API pública

**Modificar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor a derivação e seu tipo somente pelo barrel público.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- ausência de `difficulty` usa `10 + rank` do efeito selecionado;
- requests legadas com CD explícita continuam funcionando;
- validação ocorre antes de consumir o roller;
- a UI não precisa duplicar a fórmula;
- `origin/main` permanece intocada.
