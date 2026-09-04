# Afeta Objetos em Cura — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** habilitar Healing contra dano de objetos registrados, exigindo
`afeta-objetos` e mantendo personagens legados compatíveis.

**Architecture:** `SessionState` registra explicitamente o tipo do participante
com um evento pequeno e backward-compatible. Os executores de Cura consultam
essa fonte única antes de selecionar consequências, compartilhando a mesma
transição já usada para personagens.

**Tech Stack:** TypeScript, Vitest, módulos de domínio puros e eventos
imutáveis de sessão.

**Spec:** `docs/superpowers/specs/2026-09-04-cure-affects-objects-design.md`

## Global Constraints

- Usar o PDF em inglês como fonte primária; não inferir tipo de alvo por texto.
- Preservar estados legados sem `kind` como participantes `character`.
- Falhas de pré-condição não podem gastar ação, rolar dado ou remover estado.
- Manter a UI e a persistência fora desta fatia.

---

### Task 1: Registrar o tipo do participante de sessão

**Files:**
- Modify: `src/modules/session-state/domain/types.ts`
- Modify: `src/modules/session-state/domain/session-state.ts`
- Modify: `src/modules/session-state/index.ts`
- Test: `src/modules/session-state/domain/session-state.test.ts`

**Interfaces:**
- Consumes: `SessionState`, `SessionEvent` e o reducer imutável existente.
- Produces: `SessionParticipantKind`, o evento `register-participant` e
  `getSessionParticipantKind(state, participantId)`.

- [x] **Step 1: Write the failing test**

Adicionar testes que registrem um objeto, preservem suas condições já
existentes, aceitem uma segunda declaração idêntica sem alteração, rejeitem
troca de `object` para `character`, rejeitem tipo inválido e façam
`getSessionParticipantKind` retornar `character` para estado legado.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- --run src/modules/session-state/domain/session-state.test.ts`

Expected: FAIL porque o tipo/evento/helper ainda não existem.

- [x] **Step 3: Write minimal implementation**

Adicionar o tipo opcional, validar `kind` quando presente, implementar o caso
`register-participant` com `changed: false` para o mesmo tipo e exportar o
helper. O reducer deve usar `emptyParticipant()` para um ID novo e clonar um
participante existente antes de alterar `kind`.

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- --run src/modules/session-state/domain/session-state.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/modules/session-state
git commit -m "feat(session): register object participants"
```

### Task 2: Bloquear ou permitir Cura para objetos

**Files:**
- Modify: `src/modules/power-uses/domain/execute-power-cure.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize.ts`
- Modify: `src/modules/power-uses/domain/execute-power-cure-stabilize-area.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure-area.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts`
- Test: `src/modules/power-uses/domain/execute-power-cure-stabilize-area.test.ts`

**Interfaces:**
- Consumes: `getSessionParticipantKind`, `Power`, `ModifierInstance` e o
  ledger atual de condições.
- Produces: uma precondição única que exige `afeta-objetos` somente para
  `object`, compartilhada pelos caminhos de Cura.

- [x] **Step 1: Write the failing test**

Adicionar casos para: Cura comum sem/com o extra em alvo objeto; Área em alvo
objeto; toque à distância e Percepção sem o extra falhando antes do roller; e
Estabilizar comum/Área respeitando a mesma exigência. Cada caso com o extra
deve remover a condição de Dano já registrada.

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/domain/execute-power-cure-area.test.ts src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts src/modules/power-uses/domain/execute-power-cure-stabilize-area.test.ts`

Expected: FAIL porque o motor atualmente trata o objeto como qualquer
participante e não exige `afeta-objetos`.

- [x] **Step 3: Write minimal implementation**

Extrair uma guarda pequena para consultar o tipo efetivo do participante e
verificar `modifierId === "afeta-objetos"` aplicado ao efeito `cura`. Executar
a guarda antes de qualquer roller, ataque de toque ou consumo; não duplicar a
seleção nem a recuperação de condições.

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-cure.test.ts src/modules/power-uses/domain/execute-power-cure-area.test.ts src/modules/power-uses/domain/execute-power-cure-at-distance.test.ts src/modules/power-uses/domain/execute-power-cure-at-perception.test.ts src/modules/power-uses/domain/execute-power-cure-stabilize.test.ts src/modules/power-uses/domain/execute-power-cure-stabilize-area.test.ts`

Expected: PASS.

- [x] **Step 5: Commit**

```bash
git add src/modules/power-uses
git commit -m "feat(cure): support healing object damage"
```

Implementation commit `b599f45` is published to `origin/release/general`.

### Task 3: Gates e documentação

**Files:**
- Modify: `docs/superpowers/specs/2026-09-04-cure-affects-objects-design.md`
- Modify: `docs/superpowers/plans/2026-09-04-cure-affects-objects.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Afeta Objetos em Cura.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Tarefas - Desenvolvimento M&M.md`

- [x] **Step 1: Run focused and complete gates**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npm run build` e
`git -c core.whitespace=cr-at-eol diff --check`.

- [x] **Step 2: Record evidence**

Atualizar spec, plano, nota de pesquisa, índice/backlog e gaps com a fonte,
limites, testes e hashes reais; preservar links Obsidian.

- [x] **Step 3: Update and publish the ledger**

The spec and plan were included in `b599f45`; the external Obsidian research
and task ledgers record the evidence and publication hash. The next
source-backed slice is `Affects Objects` in `Weaken` (Chapter 6, p. 186).
