# SDD ledger — attack consequences

## Identity

- Branch: `release/general`
- Workspace: `/Users/marcos.lopes/Documents/@cherry-c/self-midnight-website`
- Execution mode: TDD

## Task matrix

| Task | Scope | Status |
|---|---|---|
| 1 | Composição de consequências | complete |
| 2 | API pública | in progress |
| 3 | Revisão, documentação e gates | not started |

## Decision log

- Ataque reutiliza a união explícita de consequências e o núcleo `applyCombatConsequence`.
- `hit`/`miss` é a única decisão automática; dano e condição continuam fornecidos pelo chamador.
- O wrapper singular preserva seu formato e delega ao caminho plural.

## Task 1 result

- `applyAttackConsequences` aplica a lista em ordem sobre estado local, delegando validação/eventos a `applyCombatConsequence`.
- `miss` retorna no-op; erro posterior não expõe estado parcial; a validação de resolução é compartilhada com o wrapper singular.
- `npm test -- --run` focado de ataque/consequências: 27 testes passaram.
- `npm run type`: passou.
