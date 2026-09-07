# Plano: autorização da observação de quebra do lock de Homing

## Tarefas

- [x] Adicionar RED para o comando autorizado e observador ausente/não
      autorizado.
- [x] Validar `observerId` opcional para compatibilidade e criar contrato de
      allowlist sem acoplar ao provedor de autenticação.
- [x] Implementar `assertHomingLockBreakAuthorized` e
      `applyAuthorizedHomingLockBreak`.
- [x] Cobrir não mutação, autorização válida e replay de evento legado.
- [x] Rodar gates focados e completos, registrando baselines preexistentes.
- [x] Atualizar o Obsidian, commitar, publicar e verificar `origin/main`.

## Fechamento

- Implementação: `ee60350` (`feat: authorize homing lock break observations`).
- Documentação: nota de design, plano concluído e notas do Obsidian alinhadas
  ao mesmo commit.
- Validação: 203 arquivos/2.029 testes; type, lint, build, Prettier direcionado
  e diff check aprovados.
- Compatibilidade: `applyEncounterEvent` e journals sem `observerId` seguem
  disponíveis para replay; a policy não é autenticação nem claims.
- Publicação: fechamento documental será o próximo commit em
  `origin/release/general`; `origin/main` deve permanecer sem alterações.

## Gates

- `npx vitest run src/modules/encounter-state/domain/encounter-state.test.ts src/modules/encounter-state/domain/encounter-event-journal.test.ts`
- `npm test`
- `npm run type`
- `npm run lint`
- `npx prettier --check` nos arquivos alterados
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
