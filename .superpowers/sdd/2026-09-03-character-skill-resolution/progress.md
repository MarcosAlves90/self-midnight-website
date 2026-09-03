# SDD ledger — character skill resolution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Resolução contextual | pending |
| 2 | API pública | pending |
| 3 | Revisão, documentação e gates | pending |

## Decision log

- `Skill.value` é tratado como graduações e `Skill.others` como bônus adicional, conforme a soma observada na UI e o custo já usado no build.
- O atributo é localizado pelo `skill.attribute`; ausência de referência é erro, não fallback silencioso para zero.
- A política mínima de treinamento é `onlyTrained && value <= 0` inválido; políticas de campanha ficam fora desta fatia.
