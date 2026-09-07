# Plano: observação de quebra do lock de Homing

## Tarefas

- [ ] Adicionar RED para cancelar um schedule já persistido sem adulterar a
      request válida.
- [ ] Criar contrato validado de razão e ocorrência (`kind` + `scheduleId`).
- [ ] Implementar remoção imutável para Homing unitário e os três schedules
      multi-alvo.
- [ ] Integrar um evento `break-homing-locks` ao reducer e ao replay, mantendo
      a união versionada como transporte dos schedules multi-alvo.
- [ ] Cobrir cancelamento parcial, idempotência, IDs desconhecidos, validação,
      não mutação e avanço sem roller.
- [ ] Rodar gates focados e completos, registrando baselines preexistentes.
- [ ] Atualizar o Obsidian, commitar, publicar e verificar `origin/main`.

## Gates

- `npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/encounter-state/domain/encounter-event-journal.test.ts`
- `npm test`
- `npm run type`
- `npm run lint`
- `npx prettier --check` nos arquivos alterados
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
