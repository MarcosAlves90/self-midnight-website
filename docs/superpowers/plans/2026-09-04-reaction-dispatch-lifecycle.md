# Plano: ciclo de vida do dispatch de Reaction

## Objetivo

Separar intents pendentes de intents já concluídos e fornecer seleção
determinística para a camada que futuramente executará Reactions.

## Tarefas

- [x] Reabrir no PDF primário a regra de ativação automática da Reaction.
- [x] Escrever testes RED para seleção, ordem, conclusão, retry e legado.
- [x] Implementar status e normalização compatível no ledger.
- [x] Implementar seleção pura e evento idempotente de conclusão.
- [x] Exportar os contratos pelo módulo de encontro.
- [x] Rodar suíte, typecheck, lint, build, Prettier e diff check.
- [x] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Referências

- [[_Pesquisa - Reaction Occurrence Dispatch]]
- [[_Pesquisa - Reaction Occurrence Discovery]]
- [[_Pesquisa - Reaction Trigger Validation]]
