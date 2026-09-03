# SDD ledger — character skill resolution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Resolução contextual | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `Skill.value` é tratado como graduações e `Skill.others` como bônus adicional, conforme a soma observada na UI e o custo já usado no build.
- O atributo é localizado pelo `skill.attribute`; ausência de referência é erro, não fallback silencioso para zero.
- A política mínima de treinamento é `onlyTrained && value <= 0` inválido; políticas de campanha ficam fora desta fatia.

## Task 3 review notes

- Revisão local concluída: a fórmula fica centralizada em `check-resolution`; referências ausentes e valores inválidos não recebem fallback silencioso.
- As notas Obsidian de perícias e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/skill-resolution`: 17 testes focados passaram.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 69 arquivos e 409 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
