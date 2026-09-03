# Plan — benefício de bônus por esforço extra

## Task 1 — Especificar a política no domínio

- Criar tipos discriminados para os três modos permitidos.
- Adicionar testes vermelhos para os quatro resultados normativos, escopo do tipo de teste, participante ausente, modo/valor incompatível e imutabilidade.
- Implementar a transformação mínima sem persistir o modificador.

## Task 2 — Expor o contrato

- Exportar operação e tipos pelo barrel de `extra-effort-uses`.
- Adicionar regressão pública para confirmar que o retorno pode ser usado como `CheckModifier`.

## Task 3 — Verificar e registrar

- Rodar foco, typecheck, lint, build, suíte completa e `git diff --check`.
- Atualizar gaps/backlog no vault Obsidian e o ledger SDD.
- Commitar e publicar somente `release/general`.
