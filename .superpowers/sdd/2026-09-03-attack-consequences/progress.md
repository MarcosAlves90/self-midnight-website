# SDD ledger — attack consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição de consequências | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- Ataque reutiliza a união explícita de consequências e o núcleo `applyCombatConsequence`.
- `hit`/`miss` é a única decisão automática; dano e condição continuam fornecidos pelo chamador.
- O wrapper singular preserva seu formato e delega ao caminho plural.

## Task 3 review notes

- Revisão local concluída: ataque e salvamento compartilham o núcleo de aplicação, e `miss` não aplica eventos após validar a lista.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 66 arquivos e 385 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: a aplicação plural mantém a decisão hit/miss no domínio de ataque e compartilha o núcleo de consequência com salvamentos.

## Task 1 result

- `applyAttackConsequences` aplica a lista em ordem sobre estado local, delegando validação/eventos a `applyCombatConsequence`.
- `miss` retorna no-op; erro posterior não expõe estado parcial; a validação de resolução é compartilhada com o wrapper singular.
- `npm test -- --run` focado de ataque/consequências: 27 testes passaram.
- `npm run type`: passou.

## Task 2 result

- `applyAttackConsequences` e `AttackConsequencesResult` foram expostos pelo barrel público de `combat-consequences`.
- O teste de contrato confirmou a aplicação de duas consequências em um ataque acertado.
- Testes focados de ataque, salvamento e barrels: 33 passaram.
- `npm run type`: passou.
