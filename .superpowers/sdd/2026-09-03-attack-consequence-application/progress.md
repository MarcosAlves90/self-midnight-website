# SDD ledger — attack consequence application

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Núcleo compartilhado e aplicação | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `AttackConsequence` reutiliza a união explícita de consequências de salvamento.
- Hit/miss é a única decisão de aplicação; nenhum catálogo editorial será interpretado.
- Validação e mapeamento de evento ficam em um núcleo comum para evitar divergência.

## Task 1 result

- `applyCombatConsequence` centraliza validação, mapeamento para `SessionEvent` e aplicação imutável.
- `applyAttackConsequence` aplica dano, fadiga ou condição em `hit` e retorna no-op em `miss`; salvamentos preservam o comportamento anterior.
- Testes focados de ataque e regressão de consequências: 30 passaram.
- `npm run type`: passou.

## Task 2 result

- `applyAttackConsequence`, `AttackConsequence`, `CombatConsequence` e `AttackConsequenceResult` foram expostos pelo barrel público de `combat-consequences`.
- O teste público confirmou dano em um ataque acertado.
- Testes focados de aplicação, regressão e barrel: 35 passaram.
- `npm run type`: passou.
