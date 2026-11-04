# Power Nullify Effortless Implementation Plan

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-effortless-design.md`  
**Data:** 2026-09-04

## Estratégia

Fatia vertical para ligar o extra específico de Nulificar já existente no
catálogo. O catálogo e o cálculo de custo permanecem declarativos; o executor
apenas decide se o ledger de Esforço Extra é necessário e mantém a ação padrão
no encounter.

## Tarefas

- [x] 1. Escrever testes RED para catálogo, custo, retry com e sem
     `Effortless` e orçamento de ação.
- [x] 2. Ligar o modifier existente `sem-esforco` à exceção de autorização no
     retry.
- [x] 3. Validar com testes focados e regressão completa.
- [x] 4. Atualizar SDD, Obsidian, typecheck, lint, build, Prettier e
     `git diff --check`.
- [x] 5. Fazer commit Conventional Commit e push para
     `origin/release/general`.

## Limites

Não ampliar a fatia para Mind Reading, Área, Broad, Simultaneous,
Concentration, persistência, replay ou UI.
