# Uso de poder de ataque — Implementation Plan

> Executar em TDD, mantendo a semântica mecânica explícita e a execução delegada.

**Objetivo:** executar um ataque originado por um efeito de `Power` sem duplicar o motor de combate.

**Spec:** `docs/superpowers/specs/2026-09-03-power-attack-use-design.md`

## Task 1: uso puro de poder

**Criar:**

- `src/modules/power-uses/domain/execute-power-attack.ts`
- `src/modules/power-uses/domain/execute-power-attack.test.ts`

**TDD:** cobrir efeito existente, efeito ausente, regra divergente, ação explícita, resolução única, delegação do consumo e imutabilidade; confirmar RED; implementar composição; confirmar GREEN e typecheck.

## Task 2: API pública

**Criar:**

- `src/modules/power-uses/index.ts`
- `src/modules/power-uses/index.test.ts`

Expor a função e os contratos próprios.

## Task 3: revisão, documentação e gates

Atualizar o ledger SDD e as notas Obsidian. Rodar typecheck, lint, suíte, build e `git diff --check`; publicar somente `release/general`.

## Definition of Done

- um efeito selecionado de `Power` pode gerar ataque executável;
- ação, alvo e modificadores continuam explícitos;
- o motor não adivinha regras a partir de texto/categoria;
- dano e consequência de acerto permanecem gaps declarados.
