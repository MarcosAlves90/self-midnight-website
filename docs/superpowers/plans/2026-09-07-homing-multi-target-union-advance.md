# Plano: avanço de turno com schedule Homing multi-alvo versionado

## Tarefas

- [ ] Adicionar teste RED que injeta Damage e Weaken pelo envelope versionado, executa um miss e verifica a visão versionada restante.
- [ ] Validar e hidratar snapshot/lista versionados no boundary de `advanceEncounterTurn`.
- [ ] Consumir vencidos pelo consumidor genérico e preservar os adaptadores especializados.
- [ ] Emitir retries pelo evento de união e derivar o resultado final depois dos re-enqueues.
- [ ] Rodar testes focados e os gates completos do repositório.
- [ ] Atualizar o Obsidian com evidências, limites e próximo gap.
- [ ] Fazer commit de implementação, commit de documentação, push e verificar `origin/main`.

## Gates

- `npx vitest run src/modules/encounter-session-state/domain/advance-encounter-turn.test.ts`
- `npm test`
- `npm run typecheck`
- `npm run lint`
- `npm run format:check`
- `npm run build`
- `git -c core.whitespace=cr-at-eol diff --check`
