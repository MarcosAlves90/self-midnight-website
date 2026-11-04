# Plan: clamp agregado de Weaken após Debilitated

> **For the agent executing this plan:** REQUIRED SUB-SKILL: Use
> `superpowers:test-driven-development` for each implementation step.

**Goal:** Fazer todos os produtores de `Weaken` respeitarem a regra de que uma
habilidade já abaixo de –5 não pode ser enfraquecida novamente até recuperar ao
menos rank –5.

**Architecture:** Um guard puro no módulo de sessão consulta a projeção de rank
agregado e as condições explícitas. Os produtores mantêm seus cálculos locais
de margem/capacidade, mas passam a perda calculada pelo guard antes de emitir
eventos. O estado evoluído é usado em loops.

**Tech stack:** TypeScript, Vitest, módulos de domínio existentes.

## Steps

- [ ] **Step 1: Especificação e RED do guard**

  Cobrir primeiro uso no limite –5, uso posterior abaixo de –5, snapshot
  ausente, condição explícita, alias de habilidade e imutabilidade.

- [ ] **Step 2: Implementar e exportar o guard**

  Adicionar `clampSessionWeakenLoss` ao `session-state` sem alterar reducers ou
  eventos.

- [ ] **Step 3: Aplicar no produtor single e reusos**

  Integrar a resolução comum e o caminho `Progressive` single. Homing,
  Secondary, Split e Multiattack que reutilizam a resolução comum devem herdar
  o comportamento.

- [ ] **Step 4: Aplicar nos produtores múltiplos**

  Integrar `Simultaneous` e `Progressive Simultaneous`, usando o estado
  evoluído entre traits.

- [ ] **Step 5: Aplicar em Concentration e completar regressões**

  Integrar a manutenção de concentração e verificar que a interrupção por
  resistência continua separada do bloqueio por debilitação.

- [ ] **Step 6: GREEN e verificação**

  Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e
  `git diff --check`.

- [ ] **Step 7: Atualizar Obsidian e publicar**

  Registrar a decisão na base de conhecimento, marcar o handoff, fazer commit
  convencional e push somente para `origin/release/general`.

## Handoff

Após esta fatia, a próxima investigação deve revisar a recuperação agregada
contra o mesmo snapshot e a cobertura de `Debilitated` em efeitos que não são
`Weaken`.
