# SDD ledger — power use dispatcher

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Contrato e dispatch | complete |
| 2 | API pública | in progress |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- `kind` é obrigatório e discriminado; o dispatcher não olha categoria ou texto do efeito.
- Ataque e salvamento continuam com adaptadores especializados e contratos próprios.
- Consequências plurais permanecem em `executePowerSavingThrowWithConsequences` e não são implicitamente aplicadas aqui.

## Task 1 result

- `executePowerUse` valida `kind` e delega ataque/salvamento aos adaptadores existentes.
- O dispatcher não faz uma segunda rolagem, não duplica consumo e não infere a operação por campos editoriais.
- `kind` inválido é rejeitado antes de chamar o roller; a entrada permanece imutável.
- `npm test -- --run src/modules/power-uses/domain/execute-power-use.test.ts`: 4 testes passaram.
- `npm run type`: passou.
