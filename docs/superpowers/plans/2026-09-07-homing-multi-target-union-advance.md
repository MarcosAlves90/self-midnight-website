# Plano: avanço de turno com schedule Homing multi-alvo versionado

## Tarefas

- [x] Adicionar teste RED que injeta Damage e Weaken pelo envelope versionado, executa um miss e verifica a visão versionada restante.
- [x] Validar e hidratar snapshot/lista versionados no boundary de `advanceEncounterTurn`.
- [x] Consumir vencidos pelo consumidor genérico e preservar os adaptadores especializados.
- [x] Emitir retries pelo evento de união e derivar o resultado final depois dos re-enqueues.
- [x] Rodar testes focados e os gates aplicáveis; registrar o baseline do Prettier global.
- [x] Atualizar o Obsidian com evidências, limites e próximo gap.
- [x] Fazer o commit de implementação; o commit documental, push e verificação de `origin/main` ficam para o fechamento.

## Gates

- `npx vitest run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run format:check`
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
