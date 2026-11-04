# Secondary Effect não acumulável por ocorrência

## Status

Proposta para implementação nesta fatia.

## Autoridade da regra

A fonte normativa é o PDF em inglês fornecido pelo usuário, Mutants &
Masterminds Deluxe Hero's Handbook, Cap. 6, p. 196 impressa (folha física
197). O modificador Secondary Effect repete um efeito instantâneo no fim do
turno do atacante na rodada seguinte, com resistência normal e sem nova jogada
de ataque. A regra também afirma que efeitos secundários iguais não acumulam:
um novo uso no ciclo seguinte deve deslocar a nova ocorrência para a rodada
posterior, enquanto outro efeito pode continuar afetando o mesmo alvo.

## Evidência no código

SecondaryEffectSchedule identifica a fonte por tipo, poder, efeito, atacante e
alvo. enqueueSecondaryEffectSchedules atualmente usa essa identidade como
chave única e substitui a ocorrência pendente. Se a primeira ocorrência vence
na rodada atual e uma nova é enfileirada antes do consumo, essa substituição
pode apagar o vencimento atual em vez de manter uma ocorrência por rodada.

## Contrato

- id continua sendo a identidade lógica da fonte do efeito.
- Cada uso bem-sucedido recebe uma occurrenceId determinística derivada de id
  e initialTurnKey.
- Ocorrências da mesma fonte em rodadas diferentes coexistem na fila e vencem
  em suas respectivas rodadas; isso representa o adiamento da nova ocorrência
  sem acumular duas resistências no mesmo vencimento.
- Reentrega idêntica da mesma ocorrência é idempotente e substitui somente a
  própria ocorrência.
- Dados legados sem occurrenceId continuam válidos; sua chave de ocorrência
  é derivada dos campos existentes.
- Efeitos diferentes, poderes diferentes, atacantes diferentes ou alvos
  diferentes permanecem independentes.
- consumeSecondaryEffectSchedules continua consumindo somente a chave de
  turno solicitada e pode devolver várias ocorrências independentes no mesmo
  turno.

## Não objetivos

- Não alterar os cálculos de Damage, Affliction ou Weaken.
- Não decidir ordem de eventos fora da fila explícita.
- Não implementar novos produtores de Secondary Effect, UI, persistência
  remota ou histórico.

## Critérios de aceitação

- Ataques iguais em 1:alice e 2:alice geram vencimentos em 2:alice e
  3:alice, ambos preservados.
- Consumir 2:alice remove apenas a primeira ocorrência; a segunda continua
  pendente para 3:alice.
- Reenfileirar duas vezes a mesma ocorrência não duplica a fila.
- Uma ocorrência legada sem occurrenceId e sua forma nova equivalente são
  tratadas como a mesma ocorrência.
- Testes focados, suíte completa, typecheck, lint, formatação, build e
  git diff --check passam.
