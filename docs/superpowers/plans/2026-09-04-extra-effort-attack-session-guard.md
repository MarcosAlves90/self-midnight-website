# Propagação de sessão nos ataques por Esforço Extra — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Impedir que os caminhos de ataque composto por Esforço Extra ignorem as restrições de Tonto e Atordoado.

**Architecture:** Reutilizar a sessão imutável já retornada pelos produtores de Esforço Extra. Encaminhá-la como contexto opcional para os motores de ataque existentes, mantendo validação, consumo e rollback nas camadas atuais.

**Tech Stack:** TypeScript, Vitest, domínio funcional existente de encontro/sessão.

**Spec:** `docs/superpowers/specs/2026-09-04-extra-effort-attack-session-guard-design.md`

## Global Constraints

- Usar o PDF em inglês fornecido pelo usuário como fonte primária para as regras de ação.
- Manter transições puras e não mutar `EncounterState`, `SessionState`, `Power` ou requests recebidos.
- Não alterar `origin/main`; publicar somente em `origin/release/general`.
- Executar TDD: teste falhando antes da alteração de produção, depois teste focado, suíte e validações do projeto.

### Task 1: Propagar sessão nos ataques compostos

**Files:**
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-attack.ts`
- Modify: `src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.ts`
- Modify: `src/modules/combat-actions/domain/consume-encounter-action.ts`
- Modify: `src/modules/combat-actions/domain/execute-attack.ts`
- Modify: `src/modules/combat-actions/domain/execute-saving-throw.ts`
- Test: `src/modules/extra-effort-uses/domain/execute-extra-effort-attack.test.ts`
- Test: `src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.test.ts`

**Interfaces:**
- Consumes: `executeAttack(encounter, request, rollD20?, session?)`,
  `executePowerAttack(encounter, request, rollD20?, session?)`,
  `applySessionEvent` e condições tipadas de sessão.
- Produces: os mesmos resultados públicos dos dois executores, agora com as
  restrições de ação aplicadas antes da rolagem e sem expor consumo parcial.

- [ ] **Step 1: Write the failing tests**

Adicionar em cada teste um helper que aplique `tonto` ou `atordoado` ao
participante `hero-1`. Para `executeExtraEffortAttack`, parametrizar um ataque
`move` e um `full` para Tonto e um ataque `standard` para Atordoado; esperar,
respectivamente, os erros `dazed participant cannot take move or full action`
e `stunned participant cannot take any action`, além de verificar que a sessão
de entrada permanece igual e o roller não é chamado. Repetir o caso
`standard` Atordoado para `executeExtraEffortPowerStuntAttack`.

```ts
it.each([
  ["tonto", "move", "dazed participant cannot take move or full action"],
  ["tonto", "full", "dazed participant cannot take move or full action"],
  ["atordoado", "standard", "stunned participant cannot take any action"],
] as const)("applies %s restriction before executing %s", (conditionId, actionType, message) => {
  const session = sessionWithCondition(conditionId);
  const before = structuredClone(session);
  const roller = vi.fn(() => 20);

  expect(() => executeExtraEffortAttack(
    startedEncounter(), session,
    { ...request, attack: { ...request.attack, actionType } },
    roller,
  )).toThrow(message);
  expect(roller).not.toHaveBeenCalled();
  expect(session).toEqual(before);
});
```

No teste do power stunt, manter o mesmo padrão com o request de ataque e
confirmar que a sessão não expõe o uso de power stunt quando a ação é
rejeitada.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- --run src/modules/extra-effort-uses/domain/execute-extra-effort-attack.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.test.ts`

Expected: FAIL nos novos casos porque os wrappers chamam os motores de ataque
sem o `SessionState` derivado.

- [ ] **Step 3: Write minimal implementation**

Em `execute-extra-effort-attack.ts`, acrescente `bonus.session` como quarto
argumento de `executeAttack`. Em
`execute-extra-effort-power-stunt-attack.ts`, acrescente `power.session` como
quarto argumento de `executePowerAttack`. Extraia em
`consume-encounter-action.ts` um preflight que valide tipo e restrição de
sessão, faça esse preflight no início de `executeAttack` e
`executeSavingThrow`, e mantenha a chamada de consumo após a resolução para
preservar o estado retornado apenas em caso de sucesso. Não altere a ordem dos
argumentos existentes nem adicione uma nova camada de domínio.

- [ ] **Step 4: Run focused tests to verify they pass**

Run: `npm test -- --run src/modules/extra-effort-uses/domain/execute-extra-effort-attack.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.test.ts`

Expected: PASS nos testes existentes e nos casos de Tonto/Atordoado; os
participantes normais continuam consumindo ação e Esforço Extra como antes.

- [ ] **Step 5: Run repository validation**

Run: `npm test -- --run`, `npm run type`, `npm run lint`, `npx prettier --check .`, `git diff --check` e `npm run build`.

Expected: suíte, tipos e build aprovados; lint sem erros, preservando apenas
avisos preexistentes documentados se aparecerem; sem diferenças de whitespace.

- [ ] **Step 6: Update SDD and Obsidian ledger**

Criar `.superpowers/sdd/2026-09-04-extra-effort-attack-session-guard/progress.md`
com fonte, RED/GREEN, testes, limitações e hash final. Acrescentar a mesma
atualização nas sete notas do vault `6.1 [AI SYSTEM]`, incluindo wikilinks
existentes, capítulo/páginas do PDF, evidência de código, contagem final e
commit publicado.

- [ ] **Step 7: Commit and push**

```bash
git add docs/superpowers/specs/2026-09-04-extra-effort-attack-session-guard-design.md docs/superpowers/plans/2026-09-04-extra-effort-attack-session-guard.md src/modules/extra-effort-uses/domain/execute-extra-effort-attack.ts src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.ts src/modules/extra-effort-uses/domain/execute-extra-effort-attack.test.ts src/modules/extra-effort-uses/domain/execute-extra-effort-power-stunt-attack.test.ts
git commit -m "fix(extra-effort): preserve attack session restrictions"
git push origin release/general
```

Depois de obter o hash, substituir o placeholder nas notas e no ledger SDD,
fazer o commit documental separado se necessário e publicar novamente.
