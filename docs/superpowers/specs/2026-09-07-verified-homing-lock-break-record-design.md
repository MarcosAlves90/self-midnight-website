# Design: caller verificado para record de lock break Homing

## Contexto

O adapter `firebase-encounter-authorization.ts` já mapeia um
`DecodedIdToken` que o Firebase Admin declarou como verificado para a
autorização Homing. O domínio já compõe essa autorização com o envelope do
journal, mas um caller ainda precisa encadear as duas funções manualmente.

## Regra e trust boundary

O PDF primário em inglês descreve a perda do lock Homing por ocultação efetiva
no sentido acurado, Countered antes do acerto ou acerto em alvo diferente
(Cap. 6, p. 193). Nenhum claim ou token é regra do livro. O adapter só aceita
o tipo `DecodedIdToken` já verificado; ele não verifica JWT nem concede
autoridade a token bruto.

## Decisão

Expor `createAuthorizedHomingLockBreakEventRecordFromVerifiedToken`, uma
composição pura que:

1. extrai `uid` e `encounterRoles` do token verificado;
2. cria a autorização explícita do subject;
3. cria o evento/record autorizado com metadata fornecida pelo caller.

Se o token não tem a role específica, a factory de domínio rejeita antes de
produzir o record. O adapter não escolhe `eventId`, timestamp, source,
observação ou política de persistência.

## Fora de escopo

Endpoint de encontro, leitura de header, chamada a `verifyIdToken`, emissão de
claims, UI e persistência Firebase permanecem fora desta fatia.
