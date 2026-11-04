# Design: expiração de lease de reaction dispatch

## Contexto

O ledger de Reaction já reserva dispatches com `claimId`, libera claims em falha e permite reclaim. O estado deliberadamente não registra horário nem consulta relógio. Sem uma fronteira explícita para o adapter, porém, um claim abandonado pode permanecer reservado indefinidamente.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define que Reaction é ativada automaticamente quando sua circunstância ocorre, inclusive fora do turno. Ela não define lease técnico, TTL, timeout ou política de retry.
- Portanto, expiração de lease é infraestrutura da plataforma, não uma nova regra de jogo.

## Decisão

- Adicionar `ReactionDispatchLease` como metadado externo com `dispatchId`, `claimId` e `claimedAt`.
- Adicionar `ReactionDispatchLeaseExpiryPolicy` com `now` e `maxAgeMs`, fornecidos pelo adapter.
- Implementar `planExpiredReactionDispatchReleases(state, leases, policy)` como função pura.
- Só propor release quando o dispatch no estado ainda estiver `claimed` e possuir exatamente o `claimId` do lease.
- Considerar expirado quando `now - claimedAt >= maxAgeMs`; timestamps futuros não expiram por acidente.
- Ordenar releases pelo `dispatchId` canônico para que a mesma entrada produza sempre o mesmo lote.
- Ignorar leases de dispatch inexistente, pendente, concluído ou com claim divergente; eles não autorizam liberar outra reserva.
- O adapter aplica o resultado emitindo o evento já existente `release-reaction-dispatches`; a função não muta, não chama relógio, rede, scheduler ou reducer.

## Invariantes

- `now`, `claimedAt` e `maxAgeMs` são números finitos; `maxAgeMs` não pode ser negativo.
- IDs vazios são inválidos.
- Leases duplicados para o mesmo dispatch são rejeitados para não esconder divergência de origem.
- Nenhum release pode ser produzido para claim que mudou desde a leitura do lease.
- A consulta só produz dados; não altera `EncounterState`.

## Critérios de aceite

1. Claim ativo e vencido gera release com o mesmo `dispatchId` e `claimId`.
2. Claim dentro do prazo ou timestamp futuro não gera release.
3. Claim divergente, estado pendente/concluído e dispatch ausente são ignorados.
4. Múltiplos releases têm ordem lexical determinística e a entrada não é mutada.
5. Entrada inválida e lease duplicado falham explicitamente.
6. Testes focados, regressão, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Escolha do valor de TTL por campanha, mestre ou produto.
- Persistência remota, relógio, fila, scheduler, métricas e envio do evento de release.
- Alterar a regra de Reaction ou o payload de resolução do poder.
