# Ciclo de vida de efeitos de sessão — Implementation Plan

> **Para agentes:** seguir TDD e usar tarefas pequenas. Manter o estado de sessão puro e preservar as APIs legadas.

**Objetivo:** dar duração e expiração determinística a condições e modificadores temporários.

**Arquitetura:** reutilizar `ConditionDuration`; `advanceSessionDurations` será a nova composição, enquanto `advanceConditionDurations` continua apenas para condições. `endSessionScene` e `recoverSessionState` serão operações puras explícitas.

**Spec:** `docs/superpowers/specs/2026-09-03-session-durations-design.md`

## Restrições globais

- Nenhum timer, relógio, estado global ou mutação.
- Expiração de modificadores segue a mesma regra de duração das condições.
- Recuperação não zera dano/fadiga nem aplica fadiga pendente automaticamente.
- APIs antigas e o formato de sessão legado permanecem compatíveis.

## Task 1: Duração e operações de ciclo

**Arquivos:**

- Modificar `src/modules/session-state/domain/types.ts`
- Modificar `src/modules/session-state/domain/session-state.ts`
- Modificar `src/modules/session-state/domain/session-state.test.ts`

### TDD

- [ ] Adicionar testes RED para duração em modificador, avanço conjunto, remoção no zero, cena, recuperação, preservação de outras durações, imutabilidade e legado.
- [ ] Rodar teste focado e confirmar RED.
- [ ] Implementar o mínimo com helpers compartilhados para evitar DRY quebrado.
- [ ] Confirmar GREEN e `npm run type`.
- [ ] Commitar `feat(session-state): expire timed session effects`.

## Task 2: API pública

**Arquivos:**

- Modificar `src/modules/session-state/index.ts`
- Modificar `src/modules/session-state/index.test.ts`
- Modificar `.superpowers/sdd/2026-09-03-session-durations/progress.md`

### TDD

- [ ] Adicionar imports públicos das três funções e confirmar RED.
- [ ] Exportar funções preservando a API atual.
- [ ] Rodar teste público/typecheck e commitar `feat(session-state): expose duration lifecycle API`.

## Task 3: Revisão, documentação e gates

**Arquivos:**

- Atualizar Obsidian `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` e `10 Backlog Priorizado - Plataforma M&M.md`.
- Atualizar o progress ledger.

### Validação final

- [ ] Revisar o diff completo de forma independente.
- [ ] Corrigir achados em RED/GREEN e commitar fix separado.
- [ ] Rodar typecheck, lint, suíte, build e diff check.
- [ ] Fazer push somente de `release/general` e confirmar `origin/main` inalterada.

## Definition of Done

- Condições e modificadores temporários expiram por rodada/cena/recuperação de modo explícito.
- APIs legadas permanecem estáveis e o estado não sofre mutação.
- A documentação registra o novo ciclo e o que ainda não é automático.
