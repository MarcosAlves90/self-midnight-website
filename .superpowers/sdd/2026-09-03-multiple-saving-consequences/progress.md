# SDD ledger — multiple saving consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição atômica | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- A lista é explícita; o motor não escolhe efeitos por grau.
- Cada item delega para `applySavingThrowConsequence`.
- Estados intermediários existem apenas localmente e nunca são retornados em caso de erro.

## Task 1 result

- `applySavingThrowConsequences` valida uma lista não vazia e delega cada item a `applySavingThrowConsequence` sobre um estado local, preservando a ordem dos eventos.
- Salvamentos resistidos retornam nenhum evento; itens inválidos posteriores nunca expõem um estado parcialmente aplicado.
- `npm test -- --run src/modules/combat-consequences/domain/apply-saving-throw-consequences.test.ts`: 5 testes passaram.
- `npm run type`: passou.

## Task 3 review notes

- Revisão local concluída: a composição reutiliza o adaptador singular, preserva a ordem declarada e mantém estados intermediários fora do contrato em caso de erro.
- A documentação de gaps e backlog foi atualizada na base Obsidian em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 59 arquivos e 332 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: a implementação mantém a fonte única no adaptador singular, preserva a ordem declarada e não retorna estado parcial em falha.

## Task 2 result

- A função `applySavingThrowConsequences` e o tipo `SavingThrowConsequencesResult` foram expostos pelo barrel público de `combat-consequences`.
- O teste de contrato confirmou a composição de dano e fadiga a partir da API pública.
- Testes focados do domínio e do barrel: 25 passaram.
- `npm run type`: passou.
