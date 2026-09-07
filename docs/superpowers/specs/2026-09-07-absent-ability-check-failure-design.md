# Especificação — falha automática de checks por Absent Ability

## Fonte normativa

O PDF inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
Handbook_, Capítulo 3, p. 109, afirma que criaturas sem uma habilidade
automaticamente falham qualquer check que requeira essa habilidade.

## Contrato

Adicionar ao domínio de sessão uma consulta pura:

```ts
getSessionCheckRestriction(
  session: SessionState,
  participantId: string,
  requiredAbilityId: AbilityId,
): SessionCheckRestriction
```

O retorno é:

- `automatic-failure` quando o participante tem `requiredAbilityId` em
  `absentAbilities`;
- `none` em qualquer outro caso, inclusive participante ausente, ausência de
  metadado, rank `-5`, `Debilitated` ou habilidade diferente.

O contrato não rola dados, não constrói `ResolutionResult`, não lança erro e
não modifica a sessão. Callers poderão usar a decisão em fatias posteriores
para emitir o resultado automático correto sem usar um d20 fictício.

## Fora de escopo

- alterar `CheckRequest`, `ResolutionResult` ou `rollCheck`;
- integrar skills, salvamentos, ataques ou checks opostos;
- inferir `requiredAbilityId` por label, rank, condição ou tipo de participante;
- definir mensagem de UI ou persistência.

## Invariantes

- a consulta é participant-scoped;
- o resultado é determinístico e não muta entrada;
- qualquer dos oito IDs canônicos pode ser requerido;
- somente ausência explícita ativa `automatic-failure`.
