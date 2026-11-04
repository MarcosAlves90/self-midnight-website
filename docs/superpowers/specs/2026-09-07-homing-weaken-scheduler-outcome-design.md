# Design: Scheduler de Homing Weaken com outcome

## Contexto

O retry Homing multi-alvo de Weaken já possui request persistível, schedule
com `occurrenceId`/`groupId` e agrupamento por ação. O executor agora retorna
`automatic-failure` quando uma ficha-alvo não possui Fortitude/Will, mas o
avanço de turno ainda chama o executor legado. Assim a agenda perde a
distinção entre hit normal e falha automática e pode expor somente o array
legado de resultados.

## Fonte normativa

- PDF inglês, Cap. 3, p. 109: habilidade ausente falha automaticamente no
  check que a exige.
- PDF inglês, Cap. 6, p. 186: Weaken usa Fortitude por padrão e pode usar
  Will como resistência alternativa.
- PDF inglês, Cap. 6, p. 193: Homing é uma nova tentativa no início do
  próximo turno, como ação livre, com uma checagem por rodada por rank.
- O envelope de scheduler é infraestrutura do motor; ele deve transportar a
  regra sem alterar o timing normativo.

## Decisão

Atualizar `advanceEncounterTurn` para consumir o executor
`executeHomingMultiTargetPowerAttackWithWeakenOutcome`:

1. adicionar `homingMultiTargetWeakenOutcomes` ao resultado do avanço;
2. preservar `homingMultiTargetWeakens` como compatibilidade, contendo apenas
   o `use` de resultados `resolved`;
3. atualizar sessão/encontro a partir de qualquer discriminante;
4. obter o próximo Homing por `result.use.homing` ou `result.homing`;
5. enfileirar somente os alvos ainda pendentes, com a identidade armazenada no
   schedule correspondente;
6. manter o schedule consumido fora do estado mesmo quando o resultado é
   `automatic-failure` e não há requeue para o alvo atingido;
7. fazer a mesma composição quando a entrada vem do estado union versionado,
   sem mudar o schema do request legado.

## Fora do escopo

- novo schema remoto ou migração de eventos já persistidos;
- lock break/claims/autorização externos;
- UI, adapters de ficha e chamadas que não fornecem `targetCharacter`;
- manutenção de Secondary/Progressive/Concentration e Damage;
- inventar grau ou perda para a falha automática.

## Invariantes

- cada schedule due é consumido uma vez;
- o agrupamento continua uma execução por grupo e por rodada;
- `occurrenceId`/`groupId` continuam associados ao target que for re-enfileirado;
- miss mantém o alvo pendente enquanto houver orçamento;
- hit automático não rola resistência e não cria trait/perda;
- callers que leem o array legado continuam recebendo resultados resolvidos.

## Critérios de aceitação

- schedule persistido com Fortitude ausente publica um outcome automático, não
  publica resultado legado e não re-enfileira o alvo atingido;
- roller é chamado somente para o ataque quando a resistência é impossível;
- schedule persistido elegível continua publicando o resultado legado e novo
  discriminante, sem alterar sessão ou rank;
- miss preserva a entrada e sua identidade ao re-enfileirar;
- entrada via union versionado usa a mesma resolução;
- entradas sem snapshot de personagem permanecem compatíveis.
