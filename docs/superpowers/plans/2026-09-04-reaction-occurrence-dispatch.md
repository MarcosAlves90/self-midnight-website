# Plano: ledger idempotente de dispatch de Reaction

## Objetivo

Registrar intents de dispatch de Reaction de forma serializável e idempotente,
sem acoplar a descoberta ao executor do poder.

## Tarefas

- [x] Reabrir no PDF primário a regra de ativação automática da Reaction.
- [x] Escrever testes RED para ID estável, lote, duplicata, conflito e validação.
- [x] Implementar o contrato de dispatch no estado do encontro.
- [x] Exportar os tipos e o compositor pelo módulo apropriado.
- [x] Rodar suíte, typecheck, lint, build, Prettier e diff check.
- [x] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Referências

- [[_Pesquisa - Reaction Occurrence Discovery]]
- [[_Pesquisa - Reaction Trigger Validation]]
- [[_Pesquisa - Reaction Effective Action]]
