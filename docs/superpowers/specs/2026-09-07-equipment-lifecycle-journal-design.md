# SDD — Journal do ciclo de vida de Equipment

## Objetivo

Tornar o ledger puro de ciclo de vida serializável e reproduzível, sem escolher
onde uma campanha ou sessão persistirá os registros. O contrato deve permitir
append ordenado, retry idempotente, detecção de conflito, parse, serialização e
replay contra o catálogo atual de `CharacterAsset`.

## Evidência arquitetural

O workspace já possui journals versionados para `SessionState` e
`EncounterState`, com `eventId`, `revision`, `recordedAt`, `source`, append,
serialização, replay e classificação `append | duplicate | conflict`. Não há
aggregate persistente de campanha, repository de sessão ou adapter remoto para
Equipment. Portanto esta fatia entrega apenas o mesmo contrato de transporte
em domínio puro.

## Fonte normativa

O PDF inglês trata falha de Equipment como uma complicação dramática e permite
reposição por tempo/recursos ou, sob decisão do mestre, Ponto Heroico on-hand
(Cap. 7, pp. 213–214). O journal preserva a fonte da adjudicação no evento,
mas não decide se a falha ocorreu, não mede tempo, não cobra recursos, não gasta
Ponto Heroico e não concede reposição.

## Contrato

- `EquipmentLifecycleEventRecord` carrega metadados de journal e um evento de
  condição/restauração já adjudicado.
- `EquipmentLifecycleJournal` usa versão explícita e revisões únicas.
- Registros são clonados e ordenados por `revision`, depois `eventId`.
- Append rejeita IDs e revisões já presentes.
- A classificação distingue primeiro append, retry equivalente e retry em
  conflito sem mutar o journal.
- Replay recebe `assets` explicitamente; o ledger valida que todas as entradas
  e eventos apontam para Equipment existente e rejeita Devices.
- O replay é determinístico e não altera o estado inicial nem os registros.

## Não objetivos

- Não criar aggregate de campanha/sessão, repository, adapter Firebase ou UI.
- Não autorizar o mestre, validar identidade remota ou resolver concorrência
  distribuída.
- Não alterar `CharacterAsset`, `SessionState`, `EncounterState` ou o fluxo de
  on-hand.

## Riscos e limites

O `source` do registro é proveniência técnica do caller; a fonte normativa da
adjudicação continua sendo `event.source`. Como não existe caller autorizado
no runtime, o journal não pode ser tratado como prova de que um mestre real
tomou a decisão. A próxima fatia deve escolher esse boundary antes de ligá-lo a
persistência.

## Validação

RED deve cobrir ordenação, replay das duas transições, round-trip JSON,
imutabilidade, append, retry equivalente, conflito, IDs/revisões duplicados,
versão inválida, catálogo ausente e Device. GREEN deve manter o contrato sem
efeitos colaterais externos.
