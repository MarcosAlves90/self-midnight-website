# SDD ledger — skill resolution

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Adaptador de domínio | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- O adaptador preserva `skillId`, mas não deriva bônus: valores calculados dependem do personagem e devem ser fornecidos como modificadores explícitos.
- O alvo continua genérico (`cd` ou `defesa`) para permitir testes contra CD fixa e testes opostos sem duplicar o resolvedor.
- A fatia não aplica estado de sessão nem persiste log.

## Task 3 review notes

- Revisão local concluída: a operação delega cálculo ao `check-resolution`, não deriva bônus implicitamente e valida requests antes do roller.
- As notas Obsidian de perícias e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task results

- `npm test -- --run src/modules/skill-resolution/domain/resolve-skill.test.ts src/modules/skill-resolution/index.test.ts`: 8 testes passaram após a barra vermelha inicial.
- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 69 arquivos e 400 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
