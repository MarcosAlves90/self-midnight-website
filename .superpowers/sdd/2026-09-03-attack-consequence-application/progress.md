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
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `AttackConsequence` reutiliza a união explícita de consequências de salvamento.
- Hit/miss é a única decisão de aplicação; nenhum catálogo editorial será interpretado.
- Validação e mapeamento de evento ficam em um núcleo comum para evitar divergência.

## Task 3 review notes

- Revisão local concluída: ataque e salvamento compartilham validação/mapeamento de consequência; a decisão hit/miss permanece no adaptador de ataque.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 65 arquivos e 378 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: ataque e salvamento compartilham o núcleo de consequência, mantendo suas validações de resolução e mensagens específicas.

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
