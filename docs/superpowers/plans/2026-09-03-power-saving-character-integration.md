# Power Saving Character Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar o modificador de salvamento derivado da ficha ao executor de poderes que já possui sessão.

**Architecture:** `executePowerSavingThrowWithSession` recebe uma ficha opcional, gera o modificador via `createCharacterSavingThrowModifier` usando o `targetId` como participante e o combina com modificadores externos/temporários. O executor sem sessão e o contrato de CD permanecem estáveis.

**Tech Stack:** TypeScript, Vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-power-saving-character-integration-design.md`

## Global Constraints

- Usar o PDF em inglês, Cap. 1, p. 15; Cap. 3, pp. 109–110; Cap. 6, p. 186.
- Reutilizar `createCharacterSavingThrowModifier` e não duplicar projeção.
- Não recalcular ou alterar CDs.
- Sem ficha, preservar todos os requests legados.
- Seguir TDD com RED observável antes do código de produção.

---

### Task 1: Integrar ficha no executor com sessão

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw-with-session.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- Modify: `src/modules/power-uses/index.ts`
- Create: `docs/superpowers/specs/2026-09-03-power-saving-character-integration-design.md`
- Create: `docs/superpowers/plans/2026-09-03-power-saving-character-integration.md`

**Interfaces:**
- Consumes: `createCharacterSavingThrowModifier`, `PowerSavingThrowUseRequest`, `SessionState` e `targetId`.
- Produces: `PowerSavingThrowWithSessionRequest` e projeção automática no executor com sessão.

- [ ] **Step 1: Escrever teste vermelho**

  Testar que ficha + sessão adicionam o bônus projetado, preservam modificadores externos/temporários, mantêm CD e deixam request legado sem ficha inalterado.

- [ ] **Step 2: Confirmar RED**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts`

  Expected: FAIL porque o tipo/integração ainda não existe.

- [ ] **Step 3: Implementar o mínimo**

  Adicionar `targetCharacter` opcional ao request e, no wrapper com sessão, inserir `createCharacterSavingThrowModifier({ character: request.targetCharacter, save: request.rule.save, session, participantId: request.targetId })` antes dos demais modificadores.

- [ ] **Step 4: Confirmar GREEN**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-saving-throw-character.test.ts`

  Expected: PASS; requests sem ficha continuam sem bônus implícito.

- [ ] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses docs/superpowers/specs/2026-09-03-power-saving-character-integration-design.md docs/superpowers/plans/2026-09-03-power-saving-character-integration.md
  git commit -m "feat(power-uses): project character saves in session"
  ```

### Task 2: Validar e documentar

**Files:**
- Create: `.superpowers/sdd/2026-09-03-power-saving-character-integration/progress.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/Diário - 2026-09-02 - Investigação M&M.md`

**Interfaces:**
- Consumes: Task 1, gates e hash do commit.
- Produces: ledger SDD e notas com a ordem dos modificadores, compatibilidade e limites.

- [ ] **Step 1: Rodar gates completos**

  Run: `npm test -- --run && npm run type && npm run lint && npm run build && git diff --check`

  Expected: suíte verde; somente warnings preexistentes conhecidos podem permanecer.

- [ ] **Step 2: Registrar ledger e atualizar Obsidian**

  Documentar RED/GREEN, validação, regra primária, commits e próxima lacuna sem inventar integração de UI.

- [ ] **Step 3: Commit e push**

  ```bash
  git add -f .superpowers/sdd/2026-09-03-power-saving-character-integration/progress.md
  git commit -m "docs: finalize power saving character ledger"
  git push origin release/general
  ```

- [ ] **Step 4: Verificar publicação**

  Run: `git status --short && git log -3 --oneline`

  Expected: árvore limpa e `origin/main` inalterada.
