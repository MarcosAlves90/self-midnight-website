# Damage Resistance Character Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrar a Resistência derivada da ficha ao executor de dano que já
possui contexto de sessão.

**Architecture:** `executePowerAttackWithDamageResistance` recebe
`targetCharacter` opcional, reutiliza `createCharacterSavingThrowModifier`
com o save `resistencia` e compõe ficha, caller e temporários após um ataque
acertado. A CD do efeito e os requests sem ficha permanecem estáveis.

**Tech Stack:** TypeScript, Vitest, Next.js.

**Spec:** `docs/superpowers/specs/2026-09-03-damage-resistance-character-integration-design.md`

## Global Constraints

- Usar o PDF em inglês, Cap. 1, p. 16, e Cap. 3, pp. 108–110.
- Reutilizar `createCharacterSavingThrowModifier`; não duplicar projeção de
  defesas ou fórmula de Toughness.
- Não recalcular a CD de dano.
- Sem ficha, preservar requests e consumo existentes.
- Seguir TDD com RED observável antes do código de produção.

---

### Task 1: Integrar ficha no executor de resistência

**Files:**
- Create: `src/modules/power-uses/domain/execute-power-attack-damage-resistance-character.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts`

**Interfaces:**
- Consumes: `createCharacterSavingThrowModifier`, `PowerAttackUseRequest`,
  `SessionState` e `use.targetId`.
- Produces: `targetCharacter` opcional no request de resistência e projeção
  automática após um ataque acertado.

- [x] **Step 1: Escrever teste vermelho**

  Cobrir ficha + modificadores manuais/temporários, VIG enfraquecida,
  compatibilidade sem ficha e miss sem consumo.

- [x] **Step 2: Confirmar RED**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-damage-resistance-character.test.ts`

  Expected: FAIL porque o request ainda não aceita a ficha nem a usa.

- [x] **Step 3: Implementar o mínimo**

  Adicionar `targetCharacter` opcional e, somente após hit, inserir o
  modificador de `resistencia` antes dos demais modificadores.

- [x] **Step 4: Confirmar GREEN**

  Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack-damage-resistance-character.test.ts`

  Expected: PASS; miss e requests sem ficha mantêm o caminho existente.

- [x] **Step 5: Commit**

  ```bash
  git add src/modules/power-uses/domain/execute-power-attack-damage-resistance.ts src/modules/power-uses/domain/execute-power-attack-damage-resistance-character.test.ts docs/superpowers/specs/2026-09-03-damage-resistance-character-integration-design.md docs/superpowers/plans/2026-09-03-damage-resistance-character-integration.md
  git commit -m "feat(power-uses): project toughness in damage resistance"
  ```

### Task 2: Validar e documentar

**Files:**
- Create: `.superpowers/sdd/2026-09-03-damage-resistance-character-integration/progress.md`
- Modify: notas relacionadas em `6.1 [AI SYSTEM]`.

- [x] **Step 1: Rodar gates completos**

  Run: `npm test -- --run && npm run type && npm run lint && npm run build && git diff --check`

- [x] **Step 2: Registrar ledger e atualizar Obsidian**

  Separar regra do livro, evidência do código, compatibilidade, limites e
  próxima lacuna; registrar os hashes reais.

- [x] **Step 3: Commit e push**

  ```bash
  git add -f .superpowers/sdd/2026-09-03-damage-resistance-character-integration/progress.md
  git commit -m "docs: finalize damage resistance character ledger"
  git push origin release/general
  ```

- [x] **Step 4: Verificar publicação**

  Run: `git status --short && git log -3 --oneline`

  Expected: árvore limpa e `origin/main` inalterada.
