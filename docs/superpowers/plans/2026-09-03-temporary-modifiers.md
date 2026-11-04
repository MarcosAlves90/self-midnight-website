# Modificadores temporários — Implementation Plan

> **Para agentes:** executar em TDD com tarefas pequenas e commits independentes. O módulo de sessão deve continuar puro e desacoplado de UI, Firebase e persistência.

**Objetivo:** armazenar modificadores temporários por participante e projetá-los no contrato de `resolveCheck` por tipo de teste.

**Arquitetura:** `SessionState` será a fonte de verdade transitória. `TemporaryModifier` reutiliza `CheckKind`/`CheckModifier` do resolvedor; `collectTemporaryModifiers` apenas filtra e mapeia, sem recalcular resolução.

**Spec:** `docs/superpowers/specs/2026-09-03-temporary-modifiers-design.md`

## Restrições globais

- Um ID de modificador é único na sessão.
- `appliesTo` ausente significa todos os tipos; lista presente é não vazia e sem duplicatas.
- Estados legados ausentes são normalizados; valores presentes inválidos são rejeitados.
- A ordem de inserção é preservada; remoção ausente é idempotente.
- Nenhuma alteração no build permanente, `resolveCheck`, pontos heroicos ou ações.

## Task 1: Domínio, projeção e testes

**Arquivos:**

- Modificar `src/modules/session-state/domain/types.ts`
- Modificar `src/modules/session-state/domain/session-state.ts`
- Modificar `src/modules/session-state/domain/session-state.test.ts`

### TDD

- [ ] Escrever testes RED para lista vazia/default, aplicar/remover, filtragem por `CheckKind`, ordem/origem, ID global, validações, migração, imutabilidade e IDs especiais.
- [ ] Rodar `npm test -- --run src/modules/session-state/domain/session-state.test.ts` e confirmar RED.
- [ ] Implementar `TemporaryModifier`, eventos, validadores, normalização e `collectTemporaryModifiers`.
- [ ] Rodar teste focado e confirmar GREEN.
- [ ] Rodar `npm run type`.
- [ ] Commitar `feat(session-state): add temporary modifiers`.

## Task 2: API pública

**Arquivos:**

- Modificar `src/modules/session-state/index.ts`
- Modificar `src/modules/session-state/index.test.ts`
- Modificar `.superpowers/sdd/2026-09-03-temporary-modifiers/progress.md`

### TDD

- [ ] Adicionar importação pública de `TemporaryModifier`, `collectTemporaryModifiers` e `CheckKind` consumido pelo contrato; confirmar RED quando aplicável.
- [ ] Exportar tipos e função sem remover a API existente.
- [ ] Rodar teste público e typecheck.
- [ ] Registrar Task 2 e commitar `feat(session-state): expose temporary modifier API`.

## Task 3: Revisão, documentação e gates

**Arquivos:**

- Atualizar notas Obsidian `04 Gaps - Combate, Condições e Recursos De Sessão.md`, `05 Gaps - Poderes, Limites e Resolução.md` e `10 Backlog Priorizado - Plataforma M&M.md`.
- Atualizar `.superpowers/sdd/2026-09-03-temporary-modifiers/progress.md`.

### Validação final

- [ ] Revisar independentemente o diff completo da fatia.
- [ ] Corrigir achados em RED/GREEN e commit separado.
- [ ] Rodar `npm run type`, `npm run lint`, `npm test -- --run`, `npm run build` e `git diff --check`.
- [ ] Fazer push somente de `release/general` e confirmar `origin/main` inalterada.

## Definition of Done

- Modificadores temporários são armazenados no estado de sessão, não na ficha permanente.
- A coleta por tipo devolve o contrato do resolvedor na ordem correta.
- Migração, validação, imutabilidade e IDs especiais têm cobertura.
- A documentação deixa explícito que duração e efeitos derivados ainda são gaps.
