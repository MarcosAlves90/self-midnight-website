# Plano: claim transacional de dispatch de Reaction

## Objetivo

Impedir seleção concorrente do mesmo intent com uma reserva idempotente e
transição explícita até a conclusão.

## Tarefas

- [x] Reabrir no PDF primário a regra de ativação automática da Reaction.
- [x] Escrever testes RED para claim, retry, concorrência, actor, conclusão e legado.
- [x] Implementar status `claimed` e contrato de claim.
- [x] Tornar conclusão dependente de claim sem quebrar retry idempotente.
- [x] Atualizar a seleção para diferenciar claimed de completed.
- [x] Rodar suíte, typecheck, lint, build, Prettier e diff check.
- [x] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Referências

- [[_Pesquisa - Reaction Dispatch Selection]]
- [[_Pesquisa - Reaction Dispatch Lifecycle]]
- [[_Pesquisa - Reaction Occurrence Dispatch]]
