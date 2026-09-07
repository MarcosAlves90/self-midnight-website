# Plano: autorização da observação de quebra do lock de Homing

## Tarefas

- [ ] Adicionar RED para o comando autorizado e observador ausente/não
      autorizado.
- [ ] Validar `observerId` opcional para compatibilidade e criar contrato de
      allowlist sem acoplar ao provedor de autenticação.
- [ ] Implementar `assertHomingLockBreakAuthorized` e
      `applyAuthorizedHomingLockBreak`.
- [ ] Cobrir não mutação, autorização válida e replay de evento legado.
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
