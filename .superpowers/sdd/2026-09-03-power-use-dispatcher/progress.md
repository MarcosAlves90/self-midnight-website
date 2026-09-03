# SDD ledger — power use dispatcher

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e dispatch | complete |
| 2 | API pública | complete |
| 3 | Revisão, documentação e gates | complete |

## Decision log

- `kind` é obrigatório e discriminado; o dispatcher não olha categoria ou texto do efeito.
- Ataque e salvamento continuam com adaptadores especializados e contratos próprios.
- Consequências plurais permanecem em `executePowerSavingThrowWithConsequences` e não são implicitamente aplicadas aqui.

## Task 3 review notes

- Revisão local concluída: o dispatcher só discrimina `kind` e delega aos adaptadores especializados, sem duplicar fórmula, rolagem ou consumo.
- As notas Obsidian de combate, poderes e backlog foram atualizadas em `6.1 [AI SYSTEM]`.

## Task 3 result

- `npm run type`: passou.
- `npm run lint`: 0 erros; 4 warnings preexistentes em `block-navigation.js`, `prettify.js`, `sorter.js` e `eslint.config.mjs`.
- `npm test -- --run`: 62 arquivos e 352 testes passaram.
- `npm run build`: passou; 18 rotas geradas, com o warning já conhecido de edge runtime desabilitando static generation nessa página.
- `git diff --check`: passou.
- Revisão local: o dispatcher possui somente a discriminação explícita e delega toda mecânica aos adaptadores existentes.

## Task 1 result

- `executePowerUse` valida `kind` e delega ataque/salvamento aos adaptadores existentes.
- O dispatcher não faz uma segunda rolagem, não duplica consumo e não infere a operação por campos editoriais.
- `kind` inválido é rejeitado antes de chamar o roller; a entrada permanece imutável.
- `npm test -- --run src/modules/power-uses/domain/execute-power-use.test.ts`: 4 testes passaram.
- `npm run type`: passou.

## Task 2 result

- `executePowerUse`, `PowerUseRequest` e `PowerUseResult` foram expostos pelo barrel público de `power-uses`.
- O teste de contrato confirmou o dispatch de ataque por uma importação pública.
- Testes focados do dispatcher e adaptadores: 17 passaram.
- `npm run type`: passou.
