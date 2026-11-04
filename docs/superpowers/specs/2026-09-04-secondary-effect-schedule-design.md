# Secondary Effect Schedule — Design Spec

## Objetivo

Dar ao motor uma fila explícita, temporal e idempotente para os `Secondary Effects` já compostos por Damage, Affliction e Weaken, preservando os requests existentes e tornando possível transportar o resultado entre transições de turno.

## Fonte primária e regra

- **Mutants & Masterminds Deluxe Hero’s Handbook**, PDF em inglês fornecido pelo usuário.
- Cap. 6, p. 196 impressa (folha física 197 do PDF): Secondary Effect de um efeito instantâneo ocorre novamente na rodada seguinte, ao fim do turno do atacante, com resistência normal e sem nova jogada de ataque.
- A mesma passagem informa que Secondary Effects não acumulam: um novo ataque com o mesmo efeito no período relevante apenas desloca o efeito secundário para outra rodada.

## Evidência do gap

Os compositores atuais retornam arrays de requests com `initialTurnKey`, e `advanceEncounterTurn` aceita esses arrays diretamente. O estado não guarda a agenda: se o chamador não transportar o array, o efeito é perdido; se o reapresentar após o consumo, ele rola novamente; se acrescentar uma nova aplicação do mesmo efeito sem coalescer, o motor acumula algo que o livro manda atrasar.

## Decisão de design

1. Criar `secondary-effect-schedule.ts` em `power-uses` com uma união discriminada para Damage, Affliction e Weaken.
2. A identidade determinística será `kind + powerId + effectId + actorId + targetId`. A fila mantém no máximo uma entrada por identidade; enfileirar a mesma origem substitui a entrada anterior e, portanto, desloca o vencimento.
3. `createSecondaryEffectSchedule(kind, request)` deriva `dueTurnKey` de `initialTurnKey`: para `round:actor`, o vencimento é `(round + 1):actor`. O parser exige formato explícito para não executar em uma rodada arbitrária.
4. `enqueueSecondaryEffectSchedules` será imutável e idempotente. `consumeSecondaryEffectSchedules` retorna entradas cujo `dueTurnKey` coincide exatamente com a chave consultada e remove-as do estado retornado.
5. `advanceEncounterTurn` aceitará o estado anterior e novas entradas, enfileirará antes de avançar a transição, consumirá somente a chave do turno que terminou e executará cada entrada consumida uma vez. Os arrays legados continuarão funcionando no caminho de compatibilidade atual.
6. Os quatro produtores já existentes de agendas (`Multiattack Damage`, `Multiattack Affliction`, `Multiattack Weaken` e `Split Damage`) também exporão uma projeção `secondaryEffectSchedules`, permitindo adoção incremental sem quebrar os campos anteriores.

## Invariantes

- O mesmo schedule reapresentado não gera duas entradas nem duas resistências.
- Uma nova agenda da mesma origem/alvo substitui a anterior e usa o novo `dueTurnKey`.
- Agendas de poderes/efeitos diferentes permanecem independentes.
- Uma entrada só é consumida na chave exata do turno do atacante; chave anterior ou posterior não a executa.
- Consumir a fila não altera `ActionBudget`, iniciativa ou a existência do ataque original.
- A fila e seus requests permanecem imutáveis para o chamador.
- O ledger não inventa geometria, autorização, replay ou recuperação; ele apenas governa identidade, vencimento e consumo.

## Fora de escopo

- Persistência em banco, IndexedDB ou arquivo de sessão.
- Deduplicação entre poderes diferentes ou entre efeitos diferentes do mesmo poder.
- Integração com UI e com o construtor de encounters.
- Combinações novas de Split/Homing/Reaction além dos produtores que já expõem Secondary Effect.

## Critérios de aceite

- Testes unitários cobrem identidade, substituição, efeitos independentes, vencimento e consumo idempotente.
- Compositores expõem schedules com vencimento no próximo turno, sem remover os campos legados.
- `advanceEncounterTurn` transporta, consome e executa schedules uma única vez, sem ação adicional.
- Suíte completa, typecheck, lint, build, Prettier e `git diff --check` passam.
