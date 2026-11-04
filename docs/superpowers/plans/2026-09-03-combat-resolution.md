# Resolução de ataques e salvamentos — Implementation Plan

> **Para agentes:** seguir TDD em tarefas pequenas, preservando o resolvedor puro e a separação entre resultado e consequência.

**Objetivo:** adicionar `resolveAttack` e `resolveSavingThrow` como adaptadores tipados de `rollCheck`.

**Arquitetura:** um módulo `combat-resolution` mantém contexto de combate e delega toda matemática a `check-resolution`. Não importa UI, Firebase, encounter ou session state.

**Spec:** `docs/superpowers/specs/2026-09-03-combat-resolution-design.md`

## Restrições globais

- Uma operação faz exatamente uma rolagem e nenhum cálculo duplicado.
- Ataque usa `kind: ataque` + `targetDefense.kind: defesa`.
- Salvamento usa `kind: salvamento` + `difficulty.kind: cd`.
- Resultado e consequência são etapas diferentes; nenhum estado é mutado.

## Task 1: Contratos e adaptadores puros

**Arquivos:**

- Criar `src/modules/combat-resolution/domain/types.ts`
- Criar `src/modules/combat-resolution/domain/resolve-combat.ts`
- Criar `src/modules/combat-resolution/domain/resolve-combat.test.ts`

### TDD

- [ ] Escrever testes RED para ataque hit/miss, salvamento resisted/failed, roller chamado uma vez, metadados preservados, validações e imutabilidade.
- [ ] Rodar `npm test -- --run src/modules/combat-resolution/domain/resolve-combat.test.ts` e confirmar RED.
- [ ] Implementar tipos/validadores/adaptadores delegando a `rollCheck`.
- [ ] Confirmar GREEN e `npm run type`.
- [ ] Commitar `feat(combat-resolution): add attack and save checks`.

## Task 2: API pública

**Arquivos:**

- Criar `src/modules/combat-resolution/index.ts`
- Criar `src/modules/combat-resolution/index.test.ts`
- Modificar `.superpowers/sdd/2026-09-03-combat-resolution/progress.md`

### TDD

- [ ] Adicionar import público de funções e tipos; confirmar RED.
- [ ] Exportar funções/tipos sem reexportar dependências internas desnecessárias.
- [ ] Rodar teste público/typecheck e commitar `feat(combat-resolution): expose combat resolution API`.

## Task 3: Revisão, documentação e gates

**Arquivos:**

- Atualizar Obsidian `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` e `10 Backlog Priorizado - Plataforma M&M.md`.
- Atualizar o progress ledger.

### Validação final

- [ ] Revisar diff completo independentemente.
- [ ] Corrigir achados em RED/GREEN com commit separado.
- [ ] Rodar typecheck, lint, suíte, build e diff check.
- [ ] Fazer push somente de `release/general` e verificar `origin/main`.

## Definition of Done

- Ataque e salvamento compartilham uma fonte de verdade matemática.
- Contexto de combate é tipado e não altera fichas ou estado de sessão.
- Validações, injeção d20 e compatibilidade têm cobertura.
- Gaps de dano, condições e aplicação continuam explícitos.
