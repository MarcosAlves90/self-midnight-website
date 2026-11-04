# Design: fila persistente para Homing unitário

## Contexto

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_ descreve
Homing no Capítulo 6, p. 193: um efeito à distância que erra pode fazer outra
rolagem no início do próximo turno como ação livre; cada rank de Homing concede
uma tentativa adicional, com no máximo uma rolagem por rodada.

O código já calcula `PowerHomingAttackRequest` com `attemptsRemaining` e
`nextTurnKey`, e `advanceEncounterTurn` já executa essa requisição quando o
chamador a repassa em `options.homingPowerAttacks`. Diferentemente das filas de
Efeito Secundário e Progressiva, porém, essa fila ainda não vive no
`EncounterState`: uma troca de tela, serialização ou replay pode perder uma
tentativa pendente.

## Problema

Uma tentativa Homing pendente é um fato de estado do encontro, não apenas uma
opção de UI. Mantê-la somente no chamador obriga cada integração a transportar
manualmente a requisição entre turnos e permite duplicação ou perda do ataque.

## Decisão

Adicionar uma fila serializável e versionável de Homing unitário ao mesmo
pipeline de eventos do `EncounterState`:

- `HomingAttackSchedule` contém `id`, `occurrenceId`, `request` e
  `dueTurnKey`.
- `HomingAttackScheduleState` contém apenas `pending`.
- eventos públicos substituem, enfileiram e consomem ocorrências pelo
  `dueTurnKey`.
- `advanceEncounterTurn` hidrata a fila legada por `options` somente quando o
  estado ainda não a possui, consome o turno atual, executa as ocorrências e
  enfileira automaticamente o próximo `result.homing`.
- a API transitória `homingPowerAttacks` continua funcionando para
  compatibilidade; resultados que ainda tenham Homing também passam a ser
  persistidos.

O identificador padrão é derivado de poder, efeito, ator, alvo e turno devido;
um `id` opcional permite distinguir duas ocorrências legítimas do mesmo poder
no mesmo turno sem usar relógio ou I/O.

## Fora do escopo

- Inferir linha de efeito, sentidos, ocultação ou perda de lock; o contrato
  existente continua exigindo que o chamador informe `homingBreakReason`.
- Persistir nesta fatia os adapters especializados de Dano, Aflição e
  Enfraquecer (unitários ou multi-alvo).
- Alterar regras de rolagem, ação, resistência ou consequências.

## Invariantes

- uma ocorrência só pode ser consumida quando seu `dueTurnKey` coincide com o
  turno ativo;
- a requisição deve pertencer a um ator e alvo existentes;
- `attemptsRemaining` é positivo e não supera as aplicações configuradas de
  Teleguiado;
- falha que produz outro Homing cria uma nova ocorrência para o próximo turno;
- sucesso, fim das tentativas ou lock informado não cria nova ocorrência;
- aplicar eventos não muta o estado ou os objetos fornecidos pelo chamador.

## Evidência e verificação

Os testes cobrirão RED/GREEN para: criação e validação da fila, round-trip por
eventos, execução automática no turno devido, requeue após nova falha,
remoção após sucesso/fim das tentativas e replay pelo journal existente.
