# Design: resultado e replay de reaction dispatch

## Contexto

O orquestrador já executa uma Reaction reservada e libera o claim quando há exceção técnica, mas um retry após a conclusão não tem um resultado mínimo persistido para devolver. Reexecutar o roller seria incorreto e poderia duplicar efeitos.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define o disparo automático de Reaction sob circunstância específica, inclusive fora do turno. Envelope, replay e idempotência são controles técnicos da plataforma.

## Decisão

- Adicionar ao dispatch um envelope opcional de execução, com `dispatchId`, `executionId`, `claimId` e outcome.
- Sucesso persiste somente `kind`, `powerId`, `effectId` e `resolutionOutcome`; o `PowerUseResult` completo continua sendo retornado na chamada original, não copiado para o ledger.
- Falha técnica persiste `executionId`, `claimId` e mensagem junto ao release, mantendo o dispatch `pending` para retry.
- `executionId` é determinístico por `dispatchId` + `claimId`; o mesmo claim não pode gerar uma segunda execução.
- Retry do mesmo claim após sucesso retorna `replayed`, devolve o envelope e não chama roller/executor novamente.
- Retry com claim diferente em dispatch concluído falha; um registro legado concluído sem envelope continua válido, mas não oferece replay automático.
- A validação exige que o envelope corresponda ao dispatch e ao claim; o reducer permanece puro e sem relógio/rede.

## Invariantes

- Outcome `succeeded` só acompanha dispatch `completed`.
- Outcome `failed` só é gravado no caminho de release e não bloqueia novo claim.
- Execução técnica não é confundida com hit, miss, resistência ou falha de salvamento.
- O payload persistido não contém o estado completo do encontro nem dados mutáveis do poder.

## Critérios de aceite

1. Sucesso grava envelope mínimo e conclui o dispatch.
2. Retry do mesmo claim retorna `replayed` sem rolar novamente.
3. Falha grava mensagem e libera o dispatch para retry.
4. Envelope, claim e dispatch inconsistentes são rejeitados sem mutação parcial.
5. Registros legados continuam sendo lidos e concluídos pelo evento antigo.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Replay do objeto completo `PowerUseResult`.
- Autenticação, TTL, prioridade, fila, persistência remota e UI.
