# Power Nullify Broad Implementation Plan

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-broad-design.md`  
**Data:** 2026-09-04

## Estratégia

Adicionar uma política de autorização mínima ao contrato já usado por
Nulificar. A comparação exata permanece a primeira opção; o caminho Broad
somente abre quando o extra está aplicado e o adapter entrega uma autorização
serializável para o descritor e os IDs aprovados.

## Tarefas

- [x] 1. Escrever testes RED para `amplo`, autorização, escopo e pré-voo.
- [x] 2. Implementar validação compartilhada e integrar usos singular/plural.
- [x] 3. Validar uso exato, Broad autorizado, rejeições e regressão completa.
- [x] 4. Atualizar SDD, Obsidian, typecheck, lint, build, Prettier e
     `git diff --check`.
- [x] 5. Fazer commit Conventional Commit e push para
     `origin/release/general`.

**Publicação:** `f011883` publicado em `origin/release/general`; `origin/main`
permanece intocada.

## Limites

Não ampliar a fatia para hierarquia automática de descritores, Área, Precise,
Randomize, geometria, persistência, replay ou UI.
