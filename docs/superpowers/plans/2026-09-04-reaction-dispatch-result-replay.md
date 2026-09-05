# Plano: resultado e replay de reaction dispatch

## Objetivo

Persistir um envelope mínimo e determinístico para impedir reexecução de uma Reaction já concluída e manter falhas técnicas observáveis.

## Fatiamento TDD/SDD

- [x] Registrar o contrato no design e no backlog do Obsidian.
- [x] Adicionar testes RED para envelope de sucesso, replay, falha persistida, inconsistência e legado.
- [x] Adicionar tipos, ID determinístico e validação do envelope.
- [x] Estender completion/release sem quebrar eventos legados.
- [x] Persistir resumo no sucesso e falha no release.
- [x] Retornar replay sem chamar executor/roller.
- [x] Exportar a API pública necessária.
- [x] Rodar suíte focada e suíte completa.
- [x] Rodar typecheck, lint, build, Prettier e `git diff --check`.
- [x] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Restrições

- Não serializar o `PowerUseResult` completo no estado do encontro.
- Não reexecutar uma conclusão já persistida.
- Preservar compatibilidade com dispatches antigos sem envelope.
- Usar Conventional Commit em inglês.
