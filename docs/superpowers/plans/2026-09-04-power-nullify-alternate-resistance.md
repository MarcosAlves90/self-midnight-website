# Power Nullify Alternate Resistance Implementation Plan

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-alternate-resistance-design.md`  
**Data:** 2026-09-04

## Estratégia

Reutilizar a validação de modifier existente e adicionar apenas a leitura da
opção de resistência e o valor fornecido pelo caller. A compatibilidade de
usuário/sujeito permanece explícita; nenhum valor de ficha será inferido.

## Tarefas

- [x] 1. Escrever testes RED para Will padrão, Fortitude, sujeito e pré-voo.
- [x] 2. Implementar a leitura/validação e exportar o tipo efetivo.
- [x] 3. Validar resistência, miss, erros e regressão completa.
- [x] 4. Atualizar SDD, Obsidian, typecheck, lint, build, Prettier e
      `git diff --check`.
- [x] 5. Fazer commit Conventional Commit e push para
      `origin/release/general`.

Publicação: `46876b0`, publicada em `origin/release/general`.

## Limites

Não ampliar a fatia para outros efeitos, alteração automática de custo, UI,
Broad, Simultaneous, persistência ou replay.
