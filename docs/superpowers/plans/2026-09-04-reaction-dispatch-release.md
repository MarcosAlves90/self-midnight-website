# Plano: release de reaction dispatch claims

## Objetivo

Permitir recuperar, de forma determinística e idempotente, reaction dispatches reservados por executores que abandonaram a execução.

## Fatiamento TDD/SDD

- [x] Registrar o contrato no design e no backlog do Obsidian.
- [x] Adicionar testes RED para release autorizado, retry, token concorrente, dispatch concluído e reclaim.
- [x] Adicionar `EncounterReactionDispatchRelease` e o evento `release-reaction-dispatches`.
- [x] Implementar validação e transição `claimed` → `pending` sem relógio oculto.
- [x] Exportar o tipo e o validador públicos.
- [x] Rodar suíte focada e suíte completa.
- [x] Rodar typecheck, lint, build, Prettier e `git diff --check`.
- [x] Atualizar documentação do Obsidian e publicar em `origin/release/general`.

## Restrições

- Manter compatibilidade com registros legados sem `status`.
- Não autenticar nem executar poderes no reducer.
- Não reabrir dispatch concluído.
- Usar Conventional Commit em inglês.
