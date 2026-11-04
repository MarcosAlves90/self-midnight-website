# Teamwork Advantage Aid Implementation Plan

> For agentic workers: REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

Goal: Implementar a ação Aid com o bônus de Teamwork e transportar o +2 para o próximo ataque aplicável do aliado.

Architecture: O resolvedor puro de combate monta um ataque contra CD 10 e mantém a regra de Teamwork local ao check. O executor de ação valida participantes, consome a ação e grava um modificador temporário no SessionState; o executor de ataque passa a consumir esse modificador por alvo, sem duplicar os modificadores já calculados pelos callers de poderes.

Tech Stack: TypeScript, Vitest, módulos de domínio existentes (combat-resolution, combat-actions, session-state, advantages).

Spec: docs/superpowers/specs/2026-09-07-teamwork-advantage-aid-design.md

## Global Constraints

- Usar o PDF inglês como fonte primária para regras, limites e interações.
- Trabalhar em uma única fatia vertical, sem implementar Team Attacks.
- Não criar ficha completa de exemplo; fixtures devem ser mínimas.
- Escrever testes antes do código de produção e observar o RED.
- Manter origin/main intocada; a publicação ocorre somente em release/general.

### Task 1: Resolver Aid e reutilizar o ID canônico de Teamwork

Files:

- Modify: src/modules/advantages/domain/ids.ts
- Modify: src/modules/combat-resolution/domain/types.ts
- Modify: src/modules/combat-resolution/domain/resolve-combat.ts
- Modify: src/modules/combat-resolution/index.ts
- Test: src/modules/combat-resolution/domain/resolve-combat.test.ts

Interfaces:

- Consumes: AdvantageInstance, CheckModifier, CheckTrait, D20Roller.
- Produces: AidRequest, AidResolution, resolveAid.

- [x] Step 1: Write the failing tests

Adicionar testes que chamem resolveAid com CD implícita 10, verifiquem sucesso
com d20 8 e modificador +2, falha com d20 7 e modificador +0, Teamwork +5
exatamente uma vez e ignorância de vantagem ausente/zero.

- [x] Step 2: Run the focused test to verify RED

Run: npx vitest run src/modules/combat-resolution/domain/resolve-combat.test.ts --reporter=dot

Expected: falha por resolveAid/tipos ainda não existirem, não por erro de
fixture.

- [x] Step 3: Implement the minimal resolver

Adicionar AidRequest/AidResolution, validação dos IDs/modificadores e
resolveAid. O resolvedor deve chamar rollCheck com kind: ataque e target:
{ label: "CD de auxílio", value: 10, kind: "cd" }, retornando bonus: 2
somente em sucesso.

- [x] Step 4: Run the focused tests to verify GREEN

Run: npx vitest run src/modules/combat-resolution/domain/resolve-combat.test.ts --reporter=dot

Expected: todos os testes de resolve-combat passam.

### Task 2: Executar Aid e registrar o bônus temporário

Files:

- Create: src/modules/combat-actions/domain/execute-aid.ts
- Modify: src/modules/combat-actions/index.ts
- Test: src/modules/combat-actions/domain/execute-aid.test.ts
- Test: src/modules/combat-actions/index.test.ts

Interfaces:

- Consumes: resolveAid, EncounterState, SessionState, consumeEncounterAction,
  applySessionEvent.
- Produces: AidExecutionRequest, AidExecutionResult,
  executeAid(encounter, session, request, rollD20?).

- [x] Step 1: Write the failing tests

Cobrir execução bem-sucedida com ação padrão e evento +2 para o aliado,
falha sem evento, Teamwork +5 no check, participante ausente antes da rolagem,
ID único do modificador e export público.

- [x] Step 2: Run the focused test to verify RED

Run: npx vitest run src/modules/combat-actions/domain/execute-aid.test.ts src/modules/combat-actions/index.test.ts --reporter=dot

Expected: falha porque executeAid e seu contrato ainda não existem.

- [x] Step 3: Implement the minimal executor

Validar a requisição e participantes, resolver o check, consumir a ação padrão,
e em sucesso aplicar um TemporaryModifier com appliesTo: ["ataque"],
appliesToDescriptors: [targetId], value: 2, consumption:
next-applicable-check, source: aid.

- [x] Step 4: Run the focused tests to verify GREEN

Run: npx vitest run src/modules/combat-actions/domain/execute-aid.test.ts src/modules/combat-actions/index.test.ts --reporter=dot

Expected: foco verde e nenhuma mutação quando a validação falha.

### Task 3: Consumir o bônus Aid no ataque correto

Files:

- Modify: src/modules/combat-actions/domain/execute-attack.ts
- Modify: src/modules/combat-actions/domain/execute-attack.test.ts

Interfaces:

- Consumes: consumeTemporaryModifiersForCheck, SessionState.
- Produces: AttackExecutionResult.session atualizado e sessionEvents para o
  consumo do modificador.

- [x] Step 1: Write the failing regression tests

Aplicar um modificador de Aid ao aliado, executar ataque contra o oponente
correto e verificar +2/remoção; repetir contra outro alvo e verificar que o
bônus não aparece nem é consumido.

- [x] Step 2: Run the focused test to verify RED

Run: npx vitest run src/modules/combat-actions/domain/execute-attack.test.ts --reporter=dot

Expected: o ataque não contém +2 e o modificador permanece, demonstrando o gap.

- [x] Step 3: Implement the minimal integration

Quando session existir, chamar consumeTemporaryModifiersForCheck(session,
attackerId, "ataque", [targetId], "aid"), acrescentar os modifiers ao
AttackRequest resolvido e devolver a sessão/eventos resultantes. Não coletar
novamente os modificadores estáticos já adicionados por executePowerAttack.

- [x] Step 4: Run focused tests

Run: npx vitest run src/modules/combat-actions/domain/execute-attack.test.ts src/modules/combat-actions/domain/execute-aid.test.ts --reporter=dot

Expected: Aid e ataques existentes passam.

### Task 4: Documentação e gates

Files:

- Modify: 6.1 [AI SYSTEM]/README.md
- Create: 6.1 [AI SYSTEM]/\_Pesquisa - Teamwork Advantage Aid.md
- Modify: 6.1 [AI SYSTEM]/00 Índice - Gaps M&M.md
- Modify: 6.1 [AI SYSTEM]/02 Mapa De Cobertura Atual.md
- Modify: 6.1 [AI SYSTEM]/10 Backlog Priorizado - Plataforma M&M.md
- Modify: 6.1 [AI SYSTEM]/\_Tarefas - Desenvolvimento M&M.md

- [x] Step 1: Run all gates

Run npx vitest run --reporter=dot, npm run type, npm run lint, npm run build,
npx prettier --check on touched files and git -c core.whitespace=cr-at-eol
diff --check.

- [x] Step 2: Update Obsidian from evidence

Registrar páginas do PDF, contrato efetivo, invariantes, testes, limitações,
hash local e status de publicação; atualizar métricas apenas com os números
observados.

- [ ] Step 3: Commit and publish

Criar um commit com feat: implement aid teamwork support, verificar o working
tree e publicar somente git push origin release/general.
