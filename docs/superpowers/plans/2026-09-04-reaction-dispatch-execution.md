# Plano: execução autorizada de reaction dispatch

## Objetivo

Conectar um dispatch reservado aos executores de poder existentes, impedindo requests cruzados e recuperando claims quando a execução falhar.

## Fatiamento TDD/SDD

- [x] Registrar o contrato no design e no backlog do Obsidian.
- [x] Adicionar testes RED para sucesso, autorização, request cruzado e exceção do executor.
- [x] Extrair uma asserção reutilizável de autorização do seletor.
- [x] Implementar request/result types e validação de vínculo com o dispatch.
- [x] Delegar para `executePowerUse`, concluir no sucesso e liberar no erro.
- [x] Exportar a API pública.
- [x] Rodar suíte focada e suíte completa.
- [x] Rodar typecheck, lint, build, Prettier e `git diff --check`.
- [x] Atualizar o vault Obsidian e publicar em `origin/release/general`.

## Restrições

- Não duplicar regras de ataque ou salvamento.
- Não usar relógio, rede ou efeitos colaterais no domínio.
- Não considerar miss/resistência como falha de execução técnica.
- Não implementar replay persistente nesta fatia.
