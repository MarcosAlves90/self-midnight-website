# Split Secondary Effect — Affliction e Weaken — Design Spec

## Objetivo

Completar a composição do extra `Split` com `Secondary Effect` para `Affliction` e `Weaken`, mantendo a graduação repartida por alvo também na resistência atrasada.

## Fonte primária e regra

- **Mutants & Masterminds Deluxe Hero's Handbook**, PDF em inglês fornecido pelo usuário.
- Cap. 6, p. 195 impressa: `Split` divide a graduação total entre alvos, com pelo menos uma graduação por alvo.
- Cap. 6, p. 196 impressa (folha física 197): `Secondary Effect` repete um efeito instantâneo na rodada seguinte, no fim do turno do atacante, com resistência normal e sem novo ataque; efeitos secundários não se acumulam.

## Evidência do gap

`executePowerSplitWithAffliction` e `executePowerSplitWithWeaken` usam `attack.rank` na resolução imediata, mas não produzem requests secundários. Os executores secundários legados também derivam o rank completo do poder, portanto apenas adicionar a agenda sem transportar a parcela faria a CD atrasada ficar incorreta.

## Decisão de design

1. Adicionar `effectRank?: number` a `SecondaryAfflictionRequest` e `SecondaryWeakenRequest`. O campo opcional preserva requests antigos, que continuam usando o rank do efeito.
2. Fazer os executores secundários encaminharem `effectRank` para o contexto de resolução quando fornecido.
3. Fazer Split Affliction e Split Weaken criarem uma request secundária por hit, com `effectRank: attack.rank`, `initialTurnKey` do atacante e os dados específicos do alvo.
4. Expor `secondaryEffectSchedules` nos dois resultados, preservando também `secondaryEffect` por alvo e os arrays legados.
5. Reutilizar o ledger comum; a composição não cria persistência, ataque, ação ou regra de acúmulo própria.

## Invariantes

- Miss não cria resistência secundária nem schedule.
- Cada hit cria no máximo um schedule para seu alvo, com a parcela de graduação correspondente.
- A resistência atrasada usa a mesma parcela de graduação do ataque inicial.
- Requests antigos sem `effectRank` continuam com a semântica anterior.
- A agenda mantém a chave do turno inicial e é consumível pelo scheduler comum.

## Fora de escopo

- `Homing`, `Reaction`, Área, geometria, alcance, cobertura, UI, persistência durável e histórico/replay.
- Alteração do cálculo de parcelas de `Split` ou dos arrays existentes.

## Critérios de aceite

- Testes cobrem rank por alvo, miss independente, schedule e resistência secundária com rank reduzido para Affliction e Weaken.
- Testes de compatibilidade cobrem requests secundários sem `effectRank`.
- Suíte, typecheck, lint, Prettier, build e diff check passam.
