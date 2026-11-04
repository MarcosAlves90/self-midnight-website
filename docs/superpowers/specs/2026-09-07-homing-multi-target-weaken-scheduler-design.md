# Local Homing Multi-target Weaken Scheduler Design

> Fonte normativa: PDF em inglês de Mutants & Masterminds Deluxe Hero's Handbook.

## Pergunta

Como o avanço de turno deve consumir uma entrada de Enfraquecer multi-alvo de
Homing preservando o `effectRank` efetivo de cada alvo?

## Evidência primária

- Cap. 6, p. 186: Weaken usa Fortitude ou Will contra `10 + rank`; perdas
  acumulam até o limite do efeito e Toughness de objetos precisa de reparo.
- Cap. 6, p. 186: Progressive Weaken faz nova resistência no fim de cada turno
  até sucesso; isso é separado do retry de Homing.
- Cap. 6, p. 193: Homing permite uma nova checagem em ação livre no início do
  próximo turno, uma por rodada, e perde lock em condições descritas no livro.
- Cap. 6, p. 195: Multiattack faz uma checagem independente por alvo.
- Cap. 6, p. 196: Split aplica o efeito em cada alvo no rank reduzido.

O livro define resistência, progressão e temporalidade; o envelope do
scheduler é contrato interno do motor.

## Evidência no código antes da fatia

- `executeHomingMultiTargetPowerAttackWithWeaken` já valida cada entry,
  transporta `effectRank`, executa em ação livre e retorna `homing`.
- `advanceEncounterTurn` já possuía schedulers de Homing unitário e de Dano e
  Aflição multi-alvo, mas não tinha entrada equivalente para Weaken.

## Decisão arquitetural

Adicionar `homingMultiTargetWeakens[actorId]` com `{ request, targetId }` e o
callback `rollHomingMultiTargetWeaken(request, targetId)`.

Executar as entradas em ordem somente para o participante ativo, encadeando
encounter/session e expondo os resultados. A fila restante permanece no
resultado até existir persistência/replay.

## Invariantes

- ator, participante e sessão devem existir e coincidir;
- alvo deve estar pendente no request;
- `effectRank` por alvo continua validado pelo executor;
- `nextTurnKey` e `attemptsRemaining` devem ser válidos;
- cada retry é uma ação livre e uma tentativa;
- estado e ledger de Weaken são encadeados sem mutar a entrada.

## Fora de escopo

Persistência/replay, seleção automática de alvo, lock completo de
sentidos/ocultação/Countered, autorização e UI; Progressive Weaken continua
com o scheduler de manutenção próprio.
