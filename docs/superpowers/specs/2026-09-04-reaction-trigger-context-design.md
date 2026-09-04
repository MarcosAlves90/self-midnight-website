# Especificação: contexto explícito para reações

## Problema

O domínio aceita `reaction` como tipo de ação e não reduz orçamento, mas não
exige o evento que autoriza a reação. Além disso, os motores de ataque e
salvamento rejeitam reação antes que um poder com esse tipo de ação possa ser
executado.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, Cap. 1, pp. 16–17: reação ocorre em
  resposta a algo que acontece, pode ocorrer fora do turno e não conta para a
  alocação normal de ações; só ocorre quando as circunstâncias determinam.
- PDF em inglês, Cap. 6, p. 195: o modificador Reaction exige uma circunstância
  de disparo específica, ativa o efeito automaticamente e pode funcionar
  repetidamente enquanto o requisito ocorrer.

## Contrato

- `EncounterReactionTrigger` é um valor serializável com `id` e `kind`, ambos
  não vazios; `kind` permanece aberto para os eventos concretos da plataforma.
- Um evento `spend-action` com `actionType: "reaction"` exige esse trigger,
  valida-o e retorna `changed: false`, sem reduzir qualquer saldo.
- Trigger não é aceito em ações que não sejam reação.
- `executeAttack` e `executeSavingThrow` aceitam reação quando o trigger está
  presente e encaminham o valor para o evento; reações continuam permitidas
  fora do turno ativo.
- `PowerAttackRule` e `PowerSavingThrowRule` carregam o trigger opcional para
  alcançar os motores sem quebrar requests de ações normais.
- Condições de sessão continuam sendo consultadas antes da rolagem; Atordoado
  não pode reagir.

## Fora de escopo

- Descobrir automaticamente quando um gatilho acontece.
- Match semântico entre `kind` e um poder, fila de interrupções, prioridade,
  contra-ataque ou limite de reações por evento.
- Histórico persistido, autorização do mestre, UI e seleção de alvos.

## Critério de aceite

Uma reação válida exige contexto explícito, pode resolver ataque/salvamento sem
consumir slots, não exige turno ativo e não pode ser criada sem gatilho ou
para uma ação não reativa.
