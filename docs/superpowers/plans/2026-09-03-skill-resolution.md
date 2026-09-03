# Teste de perícia executável — Implementation Plan

> Executar em TDD, usando o resolvedor genérico como núcleo e mantendo a integração de personagem para uma fatia posterior.

**Objetivo:** tornar testes de perícia identificáveis e executáveis pela API pública do motor.

**Spec:** `docs/superpowers/specs/2026-09-03-skill-resolution-design.md`

## Task 1: adaptador de domínio

**Criar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-skill.ts`
- `src/modules/skill-resolution/domain/resolve-skill.test.ts`

**TDD:** cobrir sucesso, falha, preservação do `skillId`, alvo de CD e defesa, imutabilidade, validação e ausência de chamada do roller em request inválida.

## Task 2: API pública

**Criar/modificar:**

- `src/modules/skill-resolution/index.ts`
- `src/modules/skill-resolution/index.test.ts`

Expor a operação, os tipos e o `D20Roller` necessário sem importar caminhos internos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- a API resolve um teste de perícia com d20 determinístico;
- o identificador da perícia fica disponível no resultado;
- a operação rejeita entradas inválidas antes da rolagem;
- o resolvedor genérico e as APIs anteriores seguem compatíveis;
- gates completos passam.
