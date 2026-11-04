# Especificação: ataque como fonte de ocorrência de reação

## Problema

O encontro já consegue registrar uma ocorrência de gatilho, mas o chamador
precisa emitir manualmente `record-reaction-trigger`. Isso permite que o fluxo
de combate conclua um ataque sem deixar disponível a circunstância objetiva de
que um participante foi atacado.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 195: uma Reaction é ativada automaticamente quando o
  evento específico ocorre e pode funcionar repetidamente enquanto a exigência
  do gatilho for satisfeita.
- Neste recorte, o motor observa a ocorrência técnica de um ataque; decidir se
  a narrativa satisfaz uma descrição mais ampla continua sendo responsabilidade
  do mestre.

## Contrato

- `AttackExecutionRequest.reactionTriggerId`, quando informado, é um id de
  correlação não vazio fornecido pelo chamador.
- Antes da rolagem, `executeAttack` registra automaticamente no encontro um
  `EncounterReactionTrigger` com `{ id, kind: "attacked", participantId:
targetId }`.
- O registro acontece em ataques normais, ataques defenseless e ataques que
  acertam ou erram; uma ação bloqueada, id inválido ou id duplicado falha antes
  da rolagem.
- O resultado expõe `emittedReactionTrigger` e preserva a ocorrência no
  `EncounterState` retornado.
- `PowerAttackRule.reactionTriggerId` encaminha a mesma capacidade pelo wrapper
  de poderes, sem duplicar a regra de gravação.
- O estado de entrada permanece imutável; a ocorrência e o consumo da ação
  aparecem apenas no estado retornado.

## Compatibilidade e limites

- O campo é opcional para preservar chamadas existentes; sem ele, o ataque
  mantém o comportamento anterior e não cria uma ocorrência automática.
- A fatia não executa reações, não decide prioridade/interrupção, não cria
  catálogo de gatilhos, não modela origem, janela, duração, expiração,
  histórico, autorização, persistência ou UI.
- O id continua sendo fornecido pelo chamador para permitir que uma reação
  posterior referencie a ocorrência sem depender de um gerador global.

## Critério de aceite

Um ataque optado como produtor registra exatamente uma ocorrência `attacked`
associada ao alvo antes do roller, retorna o mesmo payload e permite que uma
reação subsequente o consuma. Falhas de validação não chamam o roller nem
alteram o estado de entrada; a capacidade também funciona pelo executor de
poderes.
