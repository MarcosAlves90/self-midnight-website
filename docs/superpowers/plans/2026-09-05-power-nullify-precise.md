# Power Nullify Precise Implementation Plan

> Executar em TDD e publicar somente em `origin/release/general`; manter
> `origin/main` intocada.

## Objetivo

Fechar a seleção parcial de efeitos do extra `Precise` de Nulificar com uma
fronteira explícita entre o conjunto disponível e os alvos escolhidos.

## Tarefas

### 1. SDD e RED

- [x] Registrar regra primária, gap, decisão e invariantes no SDD.
- [x] Adicionar testes de catálogo, seleção completa, seleção parcial e
      validações de IDs.
- [x] Executar a suíte focada e confirmar as falhas antes da produção.

### 2. Catálogo e contrato

- [x] Adicionar `preciso-nulificar` como extra flat específico.
- [x] Adicionar `availableEffectIds` ao request Simultaneous.
- [x] Exportar a constante pública do modifier.

### 3. Validação e execução

- [x] Exigir conjunto disponível para seleção parcial com Precise.
- [x] Exigir conjunto completo quando o conjunto for informado sem Precise.
- [x] Preservar requests legados sem conjunto disponível e a ordem dos alvos.

### 4. Verificação e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian com fonte, implementação, limites e hash.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.
