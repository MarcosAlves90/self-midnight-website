# Homing + Multiattack + Affliction

## Objetivo

Permitir que misses de `Multiattack + Affliction` com `Homing` sejam
retentados por alvo, em ação livre, preservando a resistência, os estágios e as
agendas que o executor unitário de Aflição já conhece.

## Autoridade e interpretação

- O PDF inglês fornecido é a fonte normativa: Aflição usa ataque e resistência
  de Fortitude ou Vontade com graus por margem (Cap. 6, p. 149); Homing oferece
  nova checagem no início do turno como ação livre (p. 193); Multiattack faz
  uma checagem independente por alvo e não cancela os demais misses (p. 195).
- O livro não descreve uma fila agregada para a composição. `uses` por alvo,
  seleção explícita e orçamento global são decisão de produto, limitada ao
  contrato atual do motor.

## Evidência do código

- `executePowerAttackWithAffliction` já publica `homing` em miss e
  `executeHomingPowerAttackWithAffliction` repete o ataque unitário em ação
  livre.
- `executePowerMultiattackWithAffliction` resolve resistência, estágios,
  `Secondary`, `Progressive` e `Concentration` por hit, mas rejeita Homing.
- A composição deve reutilizar o executor unitário; o wrapper não deve copiar
  as regras de estágio ou as agendas.

## Contrato

`PowerHomingMultiTargetAfflictionRequest` contém requests completos de Aflição
por alvo, `attemptsRemaining` e `nextTurnKey`. O retry recebe `targetId`, troca
somente `actionType` para `free` e retorna o resultado unitário sem a fila
unitária interna, além da fila especializada restante.

## Invariantes

- A ação inicial continua única e cada alvo recebe uma checagem independente.
- Somente misses entram na fila; hit encerra o lock daquele alvo, enquanto miss
  ordinário conserva a entrada e consome uma tentativa no retry.
- Resistência, estágio, `Secondary`, `Progressive`, `Concentration`, eventos e
  sessão continuam sob responsabilidade do executor unitário.
- A fila não implementa scheduler global, persistência/replay, autorização,
  sentidos/ocultação, Countering ou troca de alvo.
