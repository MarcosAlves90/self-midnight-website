# Resolvedor de Testes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar um resolvedor puro de testes de M&M para d20 + modificadores contra CD/defesa, com graus explicáveis e rolagem injetável.

**Architecture:** Manter `resolveCheck` como função pura no módulo `check-resolution/domain`, recebendo o d20 já rolado e devolvendo um `ResolutionResult` completo. Um adaptador de aplicação fará uma única rolagem de d20 por meio de uma dependência injetável e delegará o cálculo ao domínio; nenhuma tela, toast, Firebase ou ficha persistida será dependência do núcleo.

**Tech Stack:** TypeScript, Vitest e o roller genérico existente somente como referência de compatibilidade.

**Spec:** docs/superpowers/specs/2026-09-02-check-resolution-design.md

## Global Constraints

- `resolveCheck` não pode usar `Math.random`, React, Firebase, toast ou estado global.
- `d20` deve ser inteiro entre 1 e 20; modificadores e alvo devem ser números finitos.
- `total = d20 + soma dos modifiers.value` e `margin = total - target.value`.
- Sucesso ocorre com `margin >= 0`; o grau de sucesso é `floor(margin / 5) + 1`.
- Falha retorna grau negativo: `-(floor(abs(margin) / 5) + 1)`.
- O adaptador deve fazer uma única rolagem de vinte faces e permitir `D20Roller` injetável.
- Resultado natural 1/20, vantagem/desvantagem, pontos heroicos, esforço extra e consequências ficam fora desta fatia.
- Os consumidores legados de `rollDice` permanecem compatíveis; não usar alvo fictício para migrá-los.
- Cada tarefa funcional deve terminar com teste passando e commit Conventional Commit pequeno.

---

## Task 1: Contratos e resolvedor puro

**Files:**
- Create: `src/modules/check-resolution/domain/types.ts`
- Create: `src/modules/check-resolution/domain/resolve-check.ts`
- Create: `src/modules/check-resolution/domain/resolve-check.test.ts`
- Create: `src/modules/check-resolution/index.ts`

**Interfaces:**
- Produces `CheckKind`, `CheckModifier`, `CheckTarget`, `CheckRequest`, `ResolutionResult` and `resolveCheck(request)` for Task 2 and future UI.

- [ ] **Step 1: Escrever os testes que falham**

Adicionar testes para os vetores:

```ts
it("resolve a successful skill check with margin and degree", () => {
  expect(resolveCheck({
    kind: "pericia",
    d20: 12,
    modifiers: [
      { label: "Agilidade", value: 4 },
      { label: "Perícia", value: 6 },
    ],
    target: { label: "CD", value: 20, kind: "cd" },
  })).toMatchObject({
    modifierTotal: 10,
    total: 22,
    margin: 2,
    degree: 1,
    outcome: "success",
  });
});

it("returns a second degree for every five points above target", () => {
  expect(resolveCheck({
    kind: "ataque",
    d20: 15,
    modifiers: [{ label: "Ataque", value: 5 }],
    target: { label: "Defesa", value: 15, kind: "defesa" },
  }).degree).toBe(2);
});

it("returns negative degrees for failures", () => {
  expect(resolveCheck({
    kind: "salvamento",
    d20: 1,
    modifiers: [{ label: "Fortitude", value: 2 }],
    target: { label: "CD", value: 10, kind: "cd" },
  })).toMatchObject({ margin: -7, degree: -2, outcome: "failure" });
});
```

Também testar empate como sucesso de primeiro grau, preservação da ordem/rótulos na `explanation` e rejeição de d20 inválido, alvo `NaN` e modificador infinito.

- [ ] **Step 2: Confirmar RED**

Run: `npm test -- --run src/modules/check-resolution/domain/resolve-check.test.ts`

Expected: FAIL porque os contratos e `resolveCheck` ainda não existem.

- [ ] **Step 3: Implementar o mínimo**

Criar os tipos da especificação e implementar `resolveCheck` com validação explícita, soma dos modificadores, total, margem, grau, outcome e uma explicação determinística. Não importar o roller genérico nem adicionar tratamento de resultado natural.

- [ ] **Step 4: Confirmar GREEN**

Run: `npm test -- --run src/modules/check-resolution/domain/resolve-check.test.ts`

Expected: todos os vetores passam.

- [ ] **Step 5: Refatorar sem mudar comportamento**

Extrair apenas helpers puros se a validação ou a explicação ficar duplicada. Reexecutar o teste focado e `npm run type`.

- [ ] **Step 6: Commit**

```bash
git add src/modules/check-resolution
git commit -m "feat(check-resolution): add pure check resolver"
```

## Task 2: Adaptador de rolagem d20 injetável

**Files:**
- Create: `src/modules/check-resolution/application/roll-check.ts`
- Create: `src/modules/check-resolution/application/roll-check.test.ts`
- Modify: `src/modules/check-resolution/index.ts`

**Interfaces:**
- Consumes `CheckRequest` without `d20` and `resolveCheck` from Task 1.
- Produces `D20Roller` and `rollCheck(request, rollD20?)`.

- [ ] **Step 1: Escrever os testes que falham**

Adicionar testes que forneçam `() => 18` e confirmem que `rollCheck` chama a fonte exatamente uma vez, devolve `d20: 18` no request/result e calcula o mesmo total/grau do domínio. Adicionar teste para a fonte devolver `0` ou `21`, esperando a validação de domínio rejeitar o resultado.

- [ ] **Step 2: Confirmar RED**

Run: `npm test -- --run src/modules/check-resolution/application/roll-check.test.ts`

Expected: FAIL porque `rollCheck` ainda não existe.

- [ ] **Step 3: Implementar o mínimo**

Implementar `rollCheck` com `rollD20 = () => Math.floor(Math.random() * 20) + 1`, chamar a fonte uma vez e delegar o objeto completo a `resolveCheck`. Manter a fonte como parâmetro opcional para testes.

- [ ] **Step 4: Confirmar GREEN**

Run: `npm test -- --run src/modules/check-resolution/application/roll-check.test.ts src/modules/check-resolution/domain/resolve-check.test.ts`

Expected: todos os testes passam.

- [ ] **Step 5: Verificar contratos e compatibilidade**

Run: `npm run type` e `npm test -- --run src/lib/dice-system src/modules/check-resolution`.

Expected: typecheck e testes existentes passam; `rollDice` não é alterado.

- [ ] **Step 6: Commit**

```bash
git add src/modules/check-resolution
git commit -m "feat(check-resolution): add injectable d20 rolling"
```

## Task 3: Documentação, validação final e investigação

**Files:**
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/04 Gaps - Combate, Condições e Recursos De Sessão.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/05 Gaps - Poderes, Limites e Resolução.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/07 Gaps - Perícias, Interações e Ferramentas De Jogo.md`
- Modify: `/Users/marcos.lopes/Documents/@black-water-v/_black/6. O Encontro das Eras/6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md`
- Modify: `.superpowers/sdd/2026-09-02-check-resolution/progress.md`

- [ ] **Step 1: Rodar os gates finais**

Run: `npm run type`, `npm run lint`, `npm test -- --run`, `npm run build` e `git diff --check`.

Expected: typecheck, lint sem erros, suíte completa e build passam; warnings preexistentes são registrados sem serem ocultados.

- [ ] **Step 2: Revisar escopo**

Confirmar que `rollDice` e seus três consumidores não foram alterados, que não há dependência React/Firebase no módulo e que a fonte aleatória pode ser controlada nos testes.

- [ ] **Step 3: Atualizar notas Obsidian**

Registrar regra de d20, total, margem e graus como evidência da fonte já investigada; registrar `resolveCheck`/`rollCheck` como implementação observada; marcar como gap o alvo ausente nas telas atuais e deixar condições, encontro, consequências, natural 1/20 e integração completa para as próximas fatias. Usar wikilinks e tags existentes, sem transcrever o livro.

- [ ] **Step 4: Atualizar ledger**

Registrar comandos, contagens, commits, limitações, arquivos externos e qualquer ruling. Marcar Task 3 concluída somente com todos os gates passando.

- [ ] **Step 5: Confirmar o commit da documentação**

Os documentos desta fatia são commitados antes do código para que o contrato acompanhe cada tarefa. A execução deve confirmar que `docs/superpowers/specs/2026-09-02-check-resolution-design.md` e `docs/superpowers/plans/2026-09-02-check-resolution.md` permanecem no histórico e que as notas Obsidian e o ledger continuam fora do commit de código.

## Definition of Done

- `resolveCheck` é puro, testável e não depende de UI, Firebase ou aleatoriedade global.
- O resultado informa d20, modificadores, total, alvo, margem, outcome e grau.
- Sucesso empatado é grau 1; margens de cinco alteram o grau; falhas retornam graus negativos.
- `rollCheck` executa uma única rolagem d20 e aceita fonte injetada.
- O roller genérico atual continua compatível e nenhuma tela recebe alvo artificial.
- Typecheck, lint, Vitest, build e diff check passam.
- A documentação registra claramente o que foi resolvido e o que continua fora do motor.
