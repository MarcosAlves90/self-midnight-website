# Character Saving Throw Absent Ability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:test-driven-development to implement this plan task-by-task.

**Goal:** Expor um outcome de salvamento de personagem que representa a falha automática de Absent Ability sem fabricar rolagem ou resultado numérico.

**Architecture:** Reutilizar a projeção de defesas já existente para descobrir habilidades ausentes. Um wrapper novo em `combat-resolution` materializa o `SavingThrowRequest`, faz o preflight e delega ao resolver legado somente no caminho elegível.

**Tech Stack:** TypeScript, Vitest, barrel exports do domínio e documentação Markdown/Obsidian.

**Spec:** `docs/superpowers/specs/2026-09-07-character-saving-throw-absent-ability-design.md`

## Global Constraints

- A fonte normativa é o PDF inglês, Cap. 3, pp. 108-109.
- `fortitude` usa a projeção de Fortitude; `vontade` usa a projeção de Will; `resistencia` usa Toughness e não falha apenas por `VIG` ausente.
- `resolveSavingThrow` e os callers legados permanecem compatíveis.
- O caminho automático não chama o roller nem cria `ResolutionResult`.
- O teste deve falhar antes da implementação e passar depois dela.

### Task 1: Definir o contrato e provar o RED

**Files:**

- Modify: `src/modules/combat-resolution/domain/types.ts`
- Create: `src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts`

**Interfaces:**

- Produces `CharacterSavingThrowRequest`, `CharacterSavingThrowResolution`, `CharacterSavingThrowAutomaticFailure` e `CharacterSavingThrowOutcome`.
- `CharacterSavingThrowRequest` contém `attackerId`, `targetId`, `effectId`, `save`, `difficulty`, `character`, `modifiers?`, `session?` e `participantId?`.
- `CharacterSavingThrowAutomaticFailure` contém `request`, `savingThrow`, `absentAbilities`, `outcome: "failed"` e `explanation`.

- [ ] **Step 1: Write the failing test**

Adicionar testes que chamem `resolveCharacterSavingThrowOutcome` com:

```ts
const base = {
  attackerId: "villain-1",
  targetId: "hero-1",
  effectId: "affliction-1",
  difficulty: { label: "CD", value: 15, kind: "cd" as const },
  character: {
    attributes: [
      { id: "VIG", value: 3 },
      { id: "PRO", value: 2 },
      { id: "INT", value: 1 },
      { id: "PRE", value: 1 },
    ],
    defenses: { fortitude: 2, vontade: 2, resistencia: 3 },
  },
};
```

Cobrir `fortitude` com `VIG` ausente, cada ausência de `INT`/`PRO`/`PRE` para
`vontade`, `resistencia` com `VIG` ausente, personagem elegível e a garantia
de que um roller que lança erro não é chamado no caminho automático.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts`

Expected: FAIL porque o resolver e os tipos ainda não existem; nenhum teste
deve passar por engano por meio de `resolveSavingThrow`.

- [ ] **Step 3: Declare the discriminated union**

Adicionar os tipos em `domain/types.ts` sem alterar `SavingThrowRequest` nem
`SavingThrowResolution`.

- [ ] **Step 4: Run the focused test again**

Run: `npx vitest run src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts`

Expected: FAIL agora pela função ainda não exportada; a falha continua sendo de
API ausente e não de fixture inválida.

### Task 2: Implementar o wrapper mínimo

**Files:**

- Create: `src/modules/combat-resolution/domain/resolve-character-saving-throw.ts`
- Modify: `src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts`

**Interfaces:**

- Consumes `CharacterSavingThrowRequest` e `createCharacterSavingThrowModifier`.
- Produces `buildCharacterSavingThrowRequest`, `getCharacterSavingThrowAutomaticFailureDetails` e `resolveCharacterSavingThrowOutcome`.

- [ ] **Step 1: Build the materialized request**

Montar um `SavingThrowRequest` com o modificador de personagem seguido de
`request.modifiers`. Reusar `createCharacterSavingThrowModifier` para manter a
projeção de defesa/Toughness em um único lugar.

- [ ] **Step 2: Detect the projected absence**

Para `fortitude` e `vontade`, ler `absentAbilities` da projeção correspondente;
para `resistencia`, retornar lista vazia. Exigir o par `session`/`participantId`
com a mesma regra das projeções existentes.

- [ ] **Step 3: Return automatic failure without rolling**

Se houver habilidades ausentes, retornar a união discriminada sem chamar
`resolveSavingThrow` nem o roller. A explicação deve identificar os IDs
ausentes, sem inventar d20, grau ou check.

- [ ] **Step 4: Delegate the eligible path**

Sem ausência, chamar `resolveSavingThrow(materialized, rollD20)` e devolver
`kind: "resolved"`, preservando request e resultado.

- [ ] **Step 5: Run focused GREEN tests**

Run: `npx vitest run src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts`

Expected: todos os casos de ausência, resistência e delegação passam.

### Task 3: Publicar a API e proteger compatibilidade

**Files:**

- Modify: `src/modules/combat-resolution/index.ts`
- Modify: `src/modules/combat-resolution/index.test.ts`

- [ ] **Step 1: Export the resolver and types**

Expor somente o novo wrapper e seus tipos pelo barrel público, preservando os
exports atuais.

- [ ] **Step 2: Add a barrel contract test**

Importar `resolveCharacterSavingThrowOutcome` do barrel e confirmar um caso
elegível e um caso automático sem imports internos.

- [ ] **Step 3: Run focused and related tests**

Run: `npx vitest run src/modules/combat-resolution/domain/resolve-character-saving-throw.test.ts src/modules/combat-resolution/index.test.ts src/modules/character-defense src/modules/combat-resolution`

Expected: PASS sem regressão nos resolvers legados.

### Task 4: Atualizar Obsidian, verificar e publicar

**Files:**

- Create: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/_Pesquisa - Character Saving Throw Absent Ability.md`
- Modify: Obsidian README, índice, mapa, gaps/backlog, tarefas e diário.

- [ ] **Step 1: Registrar a evidência primária**

Documentar Cap. 3, pp. 108-109, a distinção Fortitude/Will/Toughness e a
limitação de que a integração em consequências ainda não está nesta fatia.

- [ ] **Step 2: Run all verification gates**

Run `npm test`, `npm run type`, `npm run lint`, `npx prettier --check` nos
arquivos alterados, `npm run build` e `git -c core.whitespace=cr-at-eol diff --check`.

- [ ] **Step 3: Commit and push**

Usar commit pequeno em `release/general`, publicar em `origin/release/general`
e confirmar que `origin/main` continua no mesmo commit.
