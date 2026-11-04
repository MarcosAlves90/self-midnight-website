# Local Homing Multi-target Damage Scheduler Design

> Fonte normativa: PDF em inglês de Mutants & Masterminds Deluxe Hero's Handbook.

## Pergunta

Como o runtime de turno deve disparar uma entrada da fila multi-alvo de
Homing sem exigir que a camada de UI chame o executor diretamente?

## Evidência primária

- Cap. 6, p. 193: Homing permite uma nova checagem em ação livre no início
  do próximo turno, com no máximo uma checagem por rodada.
- Cap. 6, p. 156: Damage usa Toughness contra `rank + 15`.
- Cap. 6, p. 195: Multiattack mantém checagens independentes por alvo.
- Cap. 6, p. 196: Split reduz o rank por parcela; a fila deve conservar
  esse request já reduzido.

O livro define a temporalidade do retry; o envelope do scheduler é contrato
interno do motor.

## Evidência no código antes da fatia

- `advanceEncounterTurn` já executa Homing unitário de Ataque, Dano e
  Enfraquecer no turno do ator.
- `executeHomingMultiTargetPowerAttackWithDamageResistance` já valida a fila,
  executa um `targetId` em ação livre e retorna a fila restante.
- Multiattack e Split publicam filas multi-alvo, mas o caller ainda precisa
  escolher o alvo e chamar o executor.

## Decisão arquitetural

Adicionar uma opção de scheduler com entradas explícitas:

- `homingMultiTargetDamageResistances[actorId]` contém `{ request, targetId }`;
- cada entrada dispara exatamente um retry no turno atual;
- `rollHomingMultiTargetDamageResistance` recebe `(request, targetId)`;
- o resultado expõe cada `PowerHomingMultiTargetDamageResistanceResult` em
  ordem de entrada, encadeando encounter e session;
- a fila restante (`result.homing`) continua sob responsabilidade do chamador
  até existir persistência/replay.

Isso reutiliza o executor existente e não cria scheduler global ou estado
oculto.

## Invariantes

- o ator da fila deve coincidir com a chave do participante;
- a entrada deve apontar para um alvo pendente e para a chave de próximo turno;
- cada entrada consome apenas uma ação livre e uma tentativa;
- consequências de Toughness e sessão encadeiam entre entradas;
- entrada e sessão originais não são mutadas.

## Verificação TDD

- RED: opção e resultado multi-alvo inexistentes; o teste não compila.
- GREEN: um retry multi-alvo executado no turno de Bob, com ação livre, CD
  e consequência preservadas; callback recebe request e targetId.
- Regressão: scheduler unitário, agendas e todos os módulos.

## Fora de escopo

Scheduler persistente, replay, Affliction/Weaken multi-alvo neste adapter,
seleção automática de alvo, lock por sentidos/ocultação/Countered e UI.
