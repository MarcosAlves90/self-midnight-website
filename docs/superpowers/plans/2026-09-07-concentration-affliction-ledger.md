# Plano: ledger de concentração de Aflição

## Tarefas

- [x] Adicionar RED para identidade, enfileiramento, reconciliação, remoção e
      participantes ausentes.
- [x] Criar contrato puro de ledger com validação e clone imutável do token.
- [x] Adicionar campo e eventos opcionais ao `EncounterState`.
- [x] Integrar reducer e journal sem mudar o executor de manutenção.
- [x] Cobrir replay, idempotência, não mutação e compatibilidade legada.
- [x] Rodar gates focados e completos, registrar no Obsidian, commitar,
      publicar e verificar `origin/main`.

## Resultado desta execução

- RED observado com a ausência do contrato de ledger; GREEN após a integração.
- Foco: 84 testes aprovados.
- Regressão: 203 arquivos / 2.032 testes aprovados.
- `npm run type`, `npm run lint`, Prettier, `npm run build` e diff check:
  aprovados; lint mantém quatro avisos históricos fora desta fatia.
- O executor de manutenção não foi alterado para consumir automaticamente o
  ledger.
- Implementação publicada em `a09f2b3` (`feat: persist concentration affliction tokens`).

## Gates

- `npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/encounter-state/domain/encounter-event-journal.test.ts`
- `npm test`
- `npm run type`
- `npm run lint`
- `npx prettier --check` nos arquivos alterados
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
