# Plan: Snapshot de ranks-base de habilidades na sessão

> **For the agent executing this plan:** REQUIRED SUB-SKILL: Use
> `superpowers:test-driven-development` for each implementation step.

**Goal:** Tornar o rank-base de habilidades disponível no estado da sessão e
derivar `Debilitated` sem confundir o limite do efeito `Weaken` com o valor da
ficha.

**Architecture:** Um contrato puro valida e clona o snapshot. O reducer de
sessão o aceita opcionalmente no registro de participante e preserva o valor
após a primeira captura. O projetor consulta o ledger de perdas existente,
mantém compatibilidade com sessões antigas e une resultados automáticos às
condições explícitas.

**Tech stack:** TypeScript, Vitest, módulos de domínio existentes.

## Steps

- [x] **Step 1: Especificação e RED do contrato**

  Registrar a decisão no SDD e escrever testes para criação, validação,
  clonagem e imutabilidade do snapshot.

- [x] **Step 2: RED do registro e da projeção**

  Cobrir registro inicial, idempotência, preenchimento posterior, conflito,
  sessões antigas, limites `–5`/`–6`, perdas múltiplas, recuperação e
  isolamento entre participantes.

- [x] **Step 3: Implementar o contrato e o reducer**

  Adicionar `BaseAbilityRankSnapshot`, validação, clone e o campo opcional em
  `ParticipantSessionState`/`register-participant`, sem alterar fichas ou
  persistência.

- [x] **Step 4: Implementar a projeção pura**

  Derivar ranks efetivos usando `getWeakenedTraitPoints`, retornar
  `unavailable` quando não houver snapshot e integrar o resultado ao catálogo
  de `Debilitated`.

- [x] **Step 5: GREEN e regressão**

  Rodar testes focados, suíte completa, typecheck, lint, Prettier, build e
  `git diff --check`.

- [x] **Step 6: Atualizar o Obsidian**

  Registrar fonte primária, contrato, evidência do código, limites e a próxima
  fatia de clamp dos produtores.

- [x] **Step 7: Commit e push**

  Publicar em `origin/release/general`, mantendo `origin/main` intacta.

## Resultado antes da publicação

- 8 testes novos da fatia e 109 testes focados de sessão aprovados.
- Regressão completa: 187 arquivos e 1.852 testes aprovados.
- `npm run type` aprovado.
- `npm run lint` aprovado com 0 erros e 4 warnings preexistentes de
  `import/no-anonymous-default-export`.
- Prettier direcionado, `npm run build` e `git diff --check` aprovados.
- Publicação: `a415c4b` confirmado em `origin/release/general`; `origin/main`
  permanece intocada.

## Handoff

A próxima fatia deve centralizar o clamp agregado de `Weaken` usando
`baseAbilityRanks` e `getWeakenedTraitPoints`, com testes para single,
secondary, simultaneous, progressive, split, multiattack e concentration.
