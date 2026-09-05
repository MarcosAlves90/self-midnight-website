# Power Nullify Sustained Implementation Plan

> Executar em TDD e publicar somente em `origin/release/general`; manter
> `origin/main` intocada.

## Objetivo

Representar a manutenção de `Concentration Nullify` como ação livre quando o
extra `Sustained` específico de Nulificar estiver presente.

## Tarefas

### 1. SDD e RED

- [x] Registrar fonte, gap, decisão, compatibilidade e aceitação no SDD.
- [x] Adicionar testes de catálogo, ledger livre, manutenção livre e token
      legado.
- [x] Executar a suíte focada e confirmar falhas antes da produção.

### 2. Catálogo e contrato

- [x] Adicionar `sustentado-nulificar` com custo `+1` por graduação.
- [x] Adicionar o marcador opcional de manutenção livre ao ledger.
- [x] Exportar a constante pública do modifier.

### 3. Execução e validação

- [x] Gravar o marcador somente na combinação Concentration + Sustained.
- [x] Validar o marcador e emitir ação livre na manutenção.
- [x] Preservar tokens legados e saldos de ações padrão/movimento.

### 4. Verificação e publicação

- [x] Rodar testes focados, regressão, typecheck, lint, build, Prettier e diff
      check.
- [x] Atualizar o vault Obsidian com fonte, implementação, limites e hash.
- [x] Commitar com Conventional Commit e publicar somente em
      `origin/release/general`.
