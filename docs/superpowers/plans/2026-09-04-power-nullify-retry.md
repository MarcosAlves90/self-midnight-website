# Power Nullify Retry Implementation Plan

**Especificação:** `docs/superpowers/specs/2026-09-04-power-nullify-retry-design.md`  
**Data:** 2026-09-04

## Estratégia

Fatia vertical para o retry condicionado por 2+ graus de falha. O executor
normal permanece responsável por uma tentativa; o retry apenas valida o
resultado anterior, autoriza Esforço Extra e delega a nova tentativa sem
duplicar a resolução de ataque/oposição.

## Tarefas

- [x] 1. Escrever testes RED para miss, falha de 1 grau, falha de 2 graus,
     retry válido, encontro/sujeito divergente e retry duplicado.
- [x] 2. Rodar o teste focado e confirmar a falha do contrato atual.
- [x] 3. Adicionar o benefício de sessão `nullify-retry` e implementar
     `executePowerNullifyRetry` com validação antes de qualquer rolagem.
- [x] 4. Exportar o executor e seus contratos pelo módulo público de
     `power-uses`, preservando `executePowerNullify`.
- [x] 5. Rodar testes focados e a regressão dos executores de poderes e sessão.
- [x] 6. Atualizar SDD, Obsidian, typecheck, lint, build, Prettier e
     `git diff --check`.
- [ ] 7. Fazer commit Conventional Commit e push para
     `origin/release/general`.

## Limites

Não adicionar histórico persistente, timer, política de retry ilimitado ou
semântica de extras de Nulificar nesta fatia.
