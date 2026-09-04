# Matching mínimo do gatilho de reação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vincular uma reação executável à circunstância estruturada declarada no efeito do poder.

**Architecture:** A definição de gatilho vive nas opções projetadas do efeito e permanece opcional para compatibilidade de dados. Os executores de poder aplicam a validação apenas no caminho `reaction`, comparando o `kind` do evento observado com a configuração sem interpretar texto.

**Tech Stack:** TypeScript, Vitest, domínio funcional de poderes e combate.

**Spec:** `docs/superpowers/specs/2026-09-04-reaction-trigger-matching-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária; Cap. 6, p. 195.
- Manter compatibilidade de carregamento de poderes antigos e não inserir propriedades opcionais `undefined` em perfis.
- Manter requests, powers e estados imutáveis.
- Não alterar `origin/main`; publicar somente em `origin/release/general`.
- Executar TDD com RED antes da implementação e validar suíte, tipos, lint, formatação, diff e build.

### Task 1: Projetar e validar a definição do gatilho

**Files:**

- Modify: `src/modules/powers/domain/types.ts`
- Modify: `src/modules/powers/domain/power-effect-profile.ts`
- Modify: `src/modules/powers/domain/power-effect-profile.test.ts`

**Interfaces:**

- Consumes: `Power.effectOptions[effectId]` e `getPowerEffectProfile`.
- Produces: `ReactionTriggerDefinition` e `PowerEffectProfile.reactionTrigger?`.

- [x] **Step 1: Write the failing test**

Adicionar um efeito `action: "reacao"` com opção
`reactionTrigger: { kind: "attacked", description: "quando o usuário é atacado" }`
e esperar que o perfil projete a definição. Adicionar uma tabela de opções
malformadas (kind vazio, description vazia e valor não objeto) que falhe com
erro determinístico.

```ts
expect(
  getPowerEffectProfile(
    createPower({
      effects: [{ ...effect, action: "reacao" }],
      effectOptions: {
        "effect-1": {
          reactionTrigger: {
            kind: "attacked",
            description: "quando o usuário é atacado",
          },
        },
      },
    }),
    "effect-1",
  ).reactionTrigger,
).toEqual({
  kind: "attacked",
  description: "quando o usuário é atacado",
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npm test -- --run src/modules/powers/domain/power-effect-profile.test.ts`

Expected: FAIL porque `EffectOptions`/perfil não projetam `reactionTrigger` e a
opção é ignorada.

- [x] **Step 3: Write minimal implementation**

Adicionar `ReactionTriggerDefinition`, tipar a opção e validar objeto, `kind`
e `description` não vazios. Projetar a propriedade no perfil apenas quando
existir, preservando o shape exato dos perfis antigos.

- [x] **Step 4: Run test to verify it passes**

Run: `npm test -- --run src/modules/powers/domain/power-effect-profile.test.ts`

Expected: PASS nos defaults, overrides existentes, projeção do gatilho e
rejeições de configuração.

### Task 2: Aplicar matching nos executores de poder

**Files:**

- Modify: `src/modules/power-uses/domain/execute-power-attack.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.ts`
- Modify: `src/modules/power-uses/domain/execute-power-attack.test.ts`
- Modify: `src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

**Interfaces:**

- Consumes: `PowerEffectProfile.reactionTrigger?`,
  `PowerAttackRule.reactionTrigger?` e
  `PowerSavingThrowRule.reactionTrigger?`.
- Produces: rejeição pré-roller para reação sem configuração ou com kind
  incompatível; resolução válida quando os kinds coincidem.

- [x] **Step 5: Write the failing tests**

Criar um power com efeito `action: "reacao"` e definição `kind: "attacked"`.
Adicionar casos de ataque e salvamento com actor não ativo e trigger
correspondente, esperando resolução e orçamento intacto. Adicionar casos para
kind incompatível e definição ausente, esperando erro antes do roller.

- [x] **Step 6: Run tests to verify they fail**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: os casos incompatíveis passam indevidamente ou falham pelo campo
ausente, pois os executores atuais não fazem matching.

- [x] **Step 7: Write minimal implementation**

Após obter o perfil, validar somente quando `rule.actionType === "reaction"`:
exigir `effect.action === "reacao"`, definição configurada e
`rule.reactionTrigger.kind === effect.reactionTrigger.kind`. Manter a
validação de forma e o encaminhamento já existentes; não comparar
`description`.

- [x] **Step 8: Run tests to verify they pass**

Run: `npm test -- --run src/modules/power-uses/domain/execute-power-attack.test.ts src/modules/power-uses/domain/execute-power-saving-throw.test.ts`

Expected: PASS para matching exato e rejeição pré-roller nos demais casos.

- [x] **Step 9: Run repository validation**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check .`, `git diff --check` e `npm run build`.

Expected: suíte, tipos e build aprovados; lint sem erros, preservando avisos
preexistentes documentados.

- [x] **Step 10: Update SDD and Obsidian ledger**

Criar `.superpowers/sdd/2026-09-04-reaction-trigger-matching/progress.md` com
fonte, RED/GREEN, testes, limites e hash final. Acrescentar a fatia às sete
notas do vault `6.1 [AI SYSTEM]`, incluindo páginas, evidência, contagem,
wikilinks existentes e commit publicado.

- [x] **Step 11: Commit and push**

```bash
git add docs/superpowers/specs/2026-09-04-reaction-trigger-matching-design.md docs/superpowers/plans/2026-09-04-reaction-trigger-matching.md src/modules/powers src/modules/power-uses
git commit -m "feat(powers): match configured reaction triggers"
git push origin release/general
```

Após obter o hash, substituir o placeholder no SDD/notas, marcar o plano como
concluído e publicar o commit documental.

## Publication

- Functional commit: `696d16b`, published to `origin/release/general`.
- SDD and Obsidian ledgers were updated with the functional commit; the
  documentation commit follows after this ledger entry.
