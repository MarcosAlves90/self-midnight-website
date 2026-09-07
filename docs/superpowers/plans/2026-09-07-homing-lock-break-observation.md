# Plano: observação de quebra do lock de Homing

## Tarefas

- [x] Adicionar RED para cancelar um schedule já persistido sem adulterar a
      request válida.
- [x] Criar contrato validado de razão e ocorrência (`kind` + `scheduleId`).
- [x] Implementar remoção imutável para Homing unitário e os três schedules
      multi-alvo.
- [x] Integrar um evento `break-homing-locks` ao reducer e ao replay, mantendo
      a união versionada como transporte dos schedules multi-alvo.
- [x] Cobrir cancelamento parcial, idempotência, IDs desconhecidos, validação,
      não mutação e avanço sem roller.
- [x] Rodar gates focados e completos, registrando baselines preexistentes.
- [x] Atualizar o Obsidian, commitar, publicar e verificar `origin/main`.

## Fechamento

- Implementação: `a5e4703`.
- Documentação: [[_Pesquisa - Homing Lock Break Observation]] no vault
  Obsidian compartilhado.
- Validação: 203 arquivos/2.028 testes; type, lint, build, Prettier
  direcionado e diff check aprovados.
- O check global de Prettier mantém o baseline histórico já documentado em
  `.polis/policy.json` e `.superpowers/sdd/*`.

## Gates

- `npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/encounter-state/domain/encounter-event-journal.test.ts`
- `npm test`
- `npm run type`
- `npm run lint`
- `npx prettier --check` nos arquivos alterados
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
