# Split + Homing + Affliction

## Objetivo

Permitir retries de Homing para misses de `Split + Affliction`, mantendo no
retry o rank reduzido da parcela original e todas as consequências de Aflição.

## Autoridade e interpretação

- O PDF inglês fornecido é normativo: Aflição usa resistência de Fortitude ou
  Vontade e condições por grau (Cap. 6, p. 149); Homing oferece nova checagem
  no início do turno como ação livre (p. 193); Split distribui ranks entre os
  alvos, faz uma checagem por alvo e cada alvo recebe seu rank reduzido (p. 196).
- A fila agregada por miss, a seleção explícita do alvo e o orçamento global
  são uma decisão de produto, não uma regra textual única do livro.

## Evidência do código

- `executePowerSplitWithAffliction` já usa o rank da parcela para resistência,
  `Secondary`, `Progressive` e `Concentration`, mas rejeita Homing.
- O executor unitário de Aflição já possui a continuação Homing; para aceitar o
  rank reduzido, o request unitário passa a aceitar `effectRank` opcional e a
  usar esse valor para resistência e continuidades.
- A fila especializada carrega `effectRank` junto de cada request, seguindo o
  precedente de `Split + Homing + Enfraquecer`.

## Contrato

`PowerHomingSplitAfflictionRequest` contém requests completos por alvo,
`effectRank` da parcela, `attemptsRemaining` e `nextTurnKey`. O retry seleciona
um alvo, troca somente a ação para `free`, delega ao executor unitário e
publica a fila restante.

## Invariantes

- A ação inicial continua uma única ação Split; cada alvo mantém sua parcela e
  uma checagem independente.
- Somente misses entram na fila; hit remove o alvo e miss ordinário o mantém,
  consumindo uma tentativa global.
- CD, estágio, `Secondary`, `Progressive`, `Concentration`, eventos e sessão
  usam o rank reduzido da entrada selecionada.
- A fila não implementa scheduler global, persistência/replay, autorização,
  sentidos/ocultação, Countering ou troca de alvo.
