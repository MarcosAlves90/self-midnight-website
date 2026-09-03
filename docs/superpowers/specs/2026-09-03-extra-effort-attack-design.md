# Design — ataque com bônus por esforço extra

## Objetivo

Conectar o benefício `bonus` a um ataque real, mantendo separados o consumo de esforço extra na sessão e o consumo da ação no encontro.

## Contrato

- `executeExtraEffortAttack(encounter, session, request, rollD20?)` recebe um request de bônus com `checkKind: "ataque"` e um `AttackExecutionRequest`.
- O participante do esforço deve ser o mesmo atacante.
- O modificador retornado por `executeExtraEffortBonus` é anexado ao ataque atual em uma nova lista de modificadores.
- O retorno expõe a transição da sessão, a resolução/ação do ataque e o request efetivo enviado ao executor.

## Invariantes

- O benefício é consumido no máximo uma vez por `turnKey`.
- O ataque continua sujeito às validações e ao orçamento de `executeAttack`.
- Falha na resolução ou no consumo da ação não expõe a sessão intermediária.
- SessionState, EncounterState, request e lista de modificadores de entrada permanecem imutáveis.

## Fora de escopo

- Aplicar consequências do ataque.
- Integrar o benefício `power` a ataques.
- Persistir o bônus como modificador temporário.
