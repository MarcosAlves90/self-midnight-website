# SDD ledger — power attack consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição operacional | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A consequência é explícita e não deriva do catálogo do `Power`.
- O uso singular será um wrapper da API plural.
- Resolução/ação e sessão continuam delegadas aos módulos existentes.

## Task 3 review notes

- Revisão local concluída: a composição plural delega a resolução e o orçamento ao adaptador de ataque e a sessão ao compositor plural.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 67 arquivos e 392 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: o uso de poder de ataque delega resolução e aplicação plural, mantém o wrapper singular e não infere consequências.

## Task 1 result

- `executePowerAttackWithConsequences` compõe `executePowerAttack` com `applyAttackConsequences`; a API singular preserva o formato de um evento.
- Hit aplica eventos ordenados, miss retorna no-op e lista vazia é rejeitada antes da rolagem.
- `npm test -- --run src/modules/power-uses/domain/execute-power-attack-consequence.test.ts`: 6 testes passaram.
- `npm run type`: passou.

## Task 2 result

- As APIs singular/plural de consequência de ataque e seus tipos foram expostas pelo barrel público de `power-uses`.
- O teste de contrato confirmou dois eventos após um ataque acertado.
- Testes focados de uso de poder e aplicação de ataque: 31 passaram.
- `npm run type`: passou.
