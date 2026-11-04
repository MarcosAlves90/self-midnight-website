# Design: record de journal para lock break Homing

## Contexto

`createAuthorizedHomingLockBreakEvent` valida a observação e produz o evento
`break-homing-locks`, enquanto `EncounterEventJournal` já persiste eventos com
`eventId`, `revision`, `recordedAt` e `source`. Ainda falta uma composição
explícita entre as duas fronteiras.

## Regra de domínio

O PDF primário em inglês estabelece que Homing usa o mesmo sentido acurado do
ataque original; ocultação efetiva pode quebrar o lock, Countered antes do
acerto encerra as chances restantes e acertar alvo diferente faz o mesmo
(Cap. 6, p. 193). A regra informa a observação, mas não autoriza caller,
emite claims nem define metadados de persistência.

## Decisão

- Expor `EncounterEventRecordMetadata` para o conjunto mínimo de metadados
  fornecido pelo caller.
- Expor `createEncounterEventRecord` no journal para validar e clonar qualquer
  evento antes de criar um record.
- Expor `createAuthorizedHomingLockBreakEventRecord`, que primeiro executa o
  command autorizado e depois o compõe com o envelope do journal.
- Reusar as validações existentes; não duplicar append, deduplicação ou replay.

## Invariantes

- observador não autorizado falha antes de qualquer record ser criado;
- `eventId`, revisão, timestamp e source são preservados e validados;
- evento e observação são cópias defensivas;
- o record resultante pode ser anexado, serializado e reproduzido pelo journal;
- nenhum token, role remoto, endpoint, relógio ou ID é inferido pelo domínio.

## Fora de escopo

Persistência Firebase, verificação de token, emissão de claims, concorrência
remota, política de retry e UI não entram nesta fatia.
