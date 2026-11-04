# Projeção única de modificadores de perícia — Implementation Plan

> Executar em TDD, extraindo somente a composição que já existe e integrando o cartão sem mudar o contrato visual da rolagem.

**Objetivo:** eliminar a duplicação de bônus de perícia entre domínio e UI.

**Spec:** `docs/superpowers/specs/2026-09-03-skill-modifier-projection-design.md`

## Task 1: projeção compartilhada

**Modificar:**

- `src/modules/skill-resolution/domain/types.ts`
- `src/modules/skill-resolution/domain/resolve-character-skill.ts`
- `src/modules/skill-resolution/domain/resolve-character-skill.test.ts`

**TDD:** cobrir rótulos/ordem, defaults, treinamento, referência do atributo, valores inválidos e imutabilidade; usar a projeção na resolução contextual.

## Task 2: integração do cartão

**Modificar:**

- `src/components/pages/status/skills/skill-card.tsx`

Fazer a rolagem informativa usar a projeção pública; impedir exceção não tratada para dados de perícia inválidos.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- a fórmula existe em um único ponto;
- `SkillCard` não soma manualmente os três componentes;
- testes de domínio continuam verdes;
- entradas inválidas não disparam uma rolagem nem quebram o componente;
- gates completos passam.
