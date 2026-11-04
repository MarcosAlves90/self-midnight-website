# Local Homing Multi-target Affliction Scheduler Design

> Fonte normativa: PDF em inglês de Mutants & Masterminds Deluxe Hero's Handbook.

## Pergunta

Como o avanço de turno deve consumir uma entrada de Aflição multi-alvo de
Homing e devolver os estágios/sessão produzidos sem duplicar o executor?

## Evidência primária

- Cap. 6, p. 149: Aflição usa resistência contra `rank + 10`, progride por
  graus e exige recuperação externa para o terceiro grau.
- Cap. 6, p. 193: Homing permite uma nova checagem em ação livre no início do
  próximo turno, com no máximo uma checagem por rodada; perda de lock encerra
  novas tentativas.
- Cap. 6, p. 195: Multiattack faz uma checagem independente por alvo.
- Cap. 6, p. 196: Split aplica o efeito em cada alvo no rank reduzido.

O livro define a regra temporal e a resolução; o envelope do scheduler é
contrato interno do motor.

## Evidência no código antes da fatia

- `executeHomingMultiTargetPowerAttackWithAffliction` já valida a fila,
  transforma o ataque em ação livre, aplica estágios e retorna `homing`.
- `advanceEncounterTurn` já agenda Homing unitário e a fila multi-alvo de Dano,
  mas não possui entrada equivalente para Aflição.

## Decisão arquitetural

Adicionar `homingMultiTargetAfflictions[actorId]` com entradas explícitas
`{ request, targetId }` e callback
`rollHomingMultiTargetAffliction(request, targetId)`.

Executar as entradas na ordem recebida somente para o participante ativo,
encadeando encounter/session e expondo os resultados de Aflição. A fila
restante permanece no resultado até existir persistência/replay.

## Invariantes

- ator, participante e sessão devem existir e coincidir;
- alvo deve estar pendente no request;
- `nextTurnKey` e `attemptsRemaining` devem ser válidos;
- cada retry é uma ação livre e uma tentativa;
- estágios, consequências e sessão usam o estado encadeado;
- nenhuma entrada recebida é mutada.

## Fora de escopo

Scheduler de Weaken, persistência/replay, seleção automática de alvo, lock
completo de sentidos/ocultação/Countered, autorização e UI.
