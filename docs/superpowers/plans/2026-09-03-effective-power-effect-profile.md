# Perfil efetivo de efeito de poder — Implementation Plan

> Executar em TDD, extraindo a validação compartilhada antes de alterar consumidores.

**Objetivo:** fornecer uma projeção única dos campos mecânicos efetivos de cada efeito.

**Spec:** `docs/superpowers/specs/2026-09-03-effective-power-effect-profile-design.md`

## Task 1: contrato e validador

**Criar/modificar:**

- `src/modules/powers/domain/power-effect-profile.ts`
- `src/modules/powers/domain/power-effect-profile.test.ts`
- `src/modules/power-uses/domain/power-use-validation.ts`

**TDD:** cobrir defaults, overrides, opções desconhecidas, IDs inválidos/duplicados e valores mecânicos inválidos; confirmar RED; implementar o perfil e preservar `getPowerEffect` como compatibilidade.

## Task 2: adoção pelos consumidores

**Modificar:**

- `src/modules/powers/domain/power-validation.ts`
- `src/modules/power-uses/domain/execute-power-attack.ts`
- `src/modules/power-uses/domain/execute-power-saving-throw.ts`

Usar o mesmo perfil para rank/alcance efetivos e expor o perfil no resultado das pontes, sem mudar a ação explícita exigida pelos requests atuais.

## Task 3: API pública, revisão e gates

Expor o perfil pelo barrel de `powers`, atualizar testes públicos e notas Obsidian, executar typecheck, lint, suíte, build e `git diff --check`, então publicar somente `release/general`.

## Definition of Done

- consumidores usam uma única fonte para os campos efetivos;
- entradas inválidas falham com mensagens específicas;
- extensões desconhecidas seguem preservadas;
- contratos atuais de uso de ataque/salvamento continuam compatíveis;
- gates completos passam.
