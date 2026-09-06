# Especificação: agenda de Progressive + Simultaneous Weaken

## Contexto

O livro de _Mutants & Masterminds_ define `Progressive Weaken` como uma nova
resistência no fim de cada turno: falha enfraquece os traços afetados
novamente; sucesso encerra o efeito, embora a recuperação dos pontos já
perdidos continue. `Simultaneous` mantém uma única resistência compartilhada
para todos os traços do conjunto.

O motor já possui o executor de manutenção compartilhada, mas o ataque inicial
e a manutenção persistente ainda não compartilham uma agenda durável. O pedido
transitório em `advanceEncounterTurn` pode perder o efeito entre chamadas.

## Objetivo

Representar cada ocorrência de `Progressive + Simultaneous Weaken` como uma
agenda versionável no `EncounterState`, publicá-la no resultado do ataque
inicial e consumi-la/reentregá-la automaticamente no fim do turno do alvo.

## Invariantes

1. Uma ocorrência tem identidade estável por poder, efeito, ator, alvo e
   conjunto de traços; a ordem do conjunto não altera a identidade.
2. A agenda só vence em `dueTurnKey` do alvo.
3. O ataque inicial só cria agenda quando houve perda efetiva e os traços
   ficaram `progressive`.
4. A manutenção usa uma única resistência para todos os traços.
5. Falha que ainda não encerrou o efeito gera a próxima ocorrência para o
   próximo turno do alvo; sucesso ou cap removem a ocorrência.
6. Reentrega da mesma ocorrência é idempotente e não duplica pendências.
7. Estados legados sem essa propriedade continuam válidos.

## Fora de escopo

- Descobrir traços automaticamente a partir do catálogo de fichas.
- Alterar a regra de recuperação de pontos já perdidos.
- Criar UI, persistência externa ou replay além do `EncounterState` e seus
  eventos existentes.

## Critérios de aceitação

- O módulo de agenda valida request, identidade, turn keys, unicidade e
  consumo por turno.
- O executor de ataque publica uma agenda somente em um acerto progressivo
  com perda efetiva.
- `advanceEncounterTurn` aceita estado/agendas, executa a manutenção vencida
  e reentrega a próxima ocorrência sem perder o conjunto de traços.
- Eventos de `EncounterState` substituem, enfileiram e consomem a agenda.
- Testes cobrem identidade independente da ordem, deduplicação, ataque inicial,
  falha com reentrega, sucesso e compatibilidade legada.

## Fonte normativa

- PDF em inglês fornecido pelo usuário, Capítulo 6, p. 186–187.
- A regra é resumida/parafraseada; o PDF é a autoridade para o comportamento,
  enquanto o código e os testes demonstram a implementação local.
