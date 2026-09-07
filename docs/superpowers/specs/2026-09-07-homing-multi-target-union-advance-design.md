# Especificação: avanço de turno com schedule Homing multi-alvo versionado

## Objetivo

Integrar o envelope `HomingMultiTargetScheduleState` ao limite de entrada e de saída de `advanceEncounterTurn`, sem duplicar o estado operacional já mantido pelos três schedules legados.

## Contrato

- `advanceEncounterTurn` aceita um snapshot versionado opcional e uma lista versionada opcional.
- O snapshot/lista é validado e aplicado através dos eventos de união; as filas especializadas continuam sendo a fonte de verdade do `EncounterState` durante esta fatia.
- O consumo de vencidos ocorre uma vez, por turno, usando o consumidor da união.
- Retries de Damage, Affliction e Weaken retornam ao mesmo envelope por eventos de união.
- O resultado expõe uma visão versionada derivada das filas especializadas finais, inclusive após retries.
- As opções e campos legados permanecem compatíveis para não quebrar snapshots e consumidores existentes.

## Invariantes

- A ordem dos entries dentro de cada família é preservada.
- Cada entrada vencida é consumida no máximo uma vez por `turnKey`.
- O turno e a política de retry de Homing não mudam; a união apenas transporta a mesma informação.
- Não há novo campo persistido no `EncounterState` nesta fatia.
- Estado de entrada e listas não são mutados.

## Fonte normativa

O PDF inglês fornecido pelo usuário é a fonte das regras: Homing permite novas tentativas no turno seguinte (Cap. 3, p. 193), e Multiattack resolve cada alvo independentemente (Cap. 3, p. 195). Esta fatia altera apenas transporte/orquestração, sem alterar esses resultados.

## Fora de escopo

- Remover os campos legados.
- Unificar ainda o armazenamento persistido dentro de `EncounterState`.
- Alterar economia de ações, bônus, rolagens, lock, ocultação ou recuperação.
