# Power Nullify Simultaneous Implementation Plan

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-simultaneous-design.md`  
**Data:** 2026-09-04

## Estratégia

Fatia vertical do extra `Simultaneous`, reutilizando o ataque e a oposição
singulares. A validação comum de alvo deve ser compartilhada para manter
descritor/Inato coerentes; somente o executor plural coordena uma ação e
várias resoluções independentes.

## Tarefas

- [x] 1. Escrever testes RED para modifier, validações, miss, hit plural,
     resistências e imutabilidade.
- [x] 2. Implementar o executor plural e exportar seus contratos públicos.
- [x] 3. Validar com testes focados e regressão completa.
- [x] 4. Atualizar SDD, Obsidian, typecheck, lint, build, Prettier e
     `git diff --check`.
- [x] 5. Fazer commit Conventional Commit e push para
     `origin/release/general`.

**Publicação:** `079b314` publicado em `origin/release/general`; `origin/main`
permanece intocada.

## Limites

Não ampliar a fatia para Área, Broad, Precise, geometria, múltiplas criaturas,
persistência, replay ou UI.
