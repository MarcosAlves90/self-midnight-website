# Plano: orçamento compartilhado de Homing multi-alvo

## Tarefas

- [x] Adicionar teste RED com dois alvos da mesma request vencendo no mesmo
      turno e demonstrar que o scheduler faz duas checagens.
- [x] Criar agrupamento determinístico compatível com schedules sem group id.
- [x] Executar uma entry por grupo e re-enfileirar todos os alvos restantes
      com a request/contagem atualizadas.
- [x] Aplicar a política a schedules persistentes, union e options legadas.
- [x] Cobrir hit, miss, budget esgotado, requests distintas e imutabilidade.
- [x] Rodar gates focados e completos; registrar qualquer baseline preexistente.
- [x] Atualizar o Obsidian, fazer commits, push e verificar `origin/main`.

## Fechamento

- Implementação: `5c9e29f`.
- Documentação do slice: [[_Pesquisa - Homing Multi-target Shared Budget]] no
  vault Obsidian compartilhado.
- Push e verificação de `origin/main` serão registrados no commit documental
  após esta atualização.

## Gates

- `npx vitest run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- `npm test`
- `npm run type`
- `npm run lint`
- `npx prettier --check` nos arquivos alterados
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
