# Especificação: ocorrência registrada de gatilho de reação

## Problema

Mesmo com `kind` e `participantId`, o chamador ainda pode inventar um trigger
no próprio request da reação. O `EncounterState` não possui uma fonte mínima
que registre que aquela circunstância foi observada.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, Cap. 6, p. 195: Reaction ativa
  automaticamente quando ocorre o evento específico; pode funcionar
  repetidamente enquanto a exigência do gatilho for satisfeita.
- O domínio técnico registra a ocorrência e mantém a possibilidade de
  repetição. A avaliação narrativa da circunstância continua sendo decisão do
  mestre e não é inferida pelo código.

## Contrato

- `EncounterEvent` recebe `record-reaction-trigger` com um
  `EncounterReactionTrigger` completo.
- O registro só é criado em encontro iniciado, exige participante existente e
  não aceita `id` duplicado.
- Uma ação `reaction` exige que o `id` exista no ledger do encontro e que
  `kind`/`participantId` sejam iguais ao registro; mismatch falha antes do
  roller.
- O ledger é imutável por transição e é preservado em cópias do estado.
- O mesmo trigger registrado pode habilitar chamadas repetidas enquanto o
  registro existir, sem consumir standard/move/free.

## Compatibilidade e limites

- O campo `reactionTriggersById` permanece opcional em estados antigos para
  preservar carregamento; estados sem registro não podem executar reações até
  registrar a ocorrência.
- Não há emissão automática a partir de ataque/toque, catálogo de `kind`,
  origem/alvo, prioridade, interrupção, janela, expiração, autorização,
  persistência ou UI.

## Critério de aceite

Uma reação só passa pelo motor quando seu trigger foi registrado antes no
encontro e corresponde integralmente ao request. Registro ausente, duplicado ou
alterado falha sem roller/mutação; registro válido mantém a reação fora do
turno e o orçamento intacto.
