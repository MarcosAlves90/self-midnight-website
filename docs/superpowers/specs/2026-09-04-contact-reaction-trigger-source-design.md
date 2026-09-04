# Especificação: contato como fonte de ocorrência de reação

## Problema

O catálogo conhece `touched`, mas o motor não possui uma fronteira explícita
para registrar que um participante tocou outro. Fazer qualquer ataque significar
toque inventaria uma regra de resolução e não cobriria a aura de Reaction do
livro.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 195: o exemplo de Doctor Shock descreve Reaction Damage
  que ocorre quando alguém toca o personagem.
- A página não define uma nova jogada universal de toque. Portanto esta fatia
  registra um contato já estabelecido pelo fluxo chamador, sem decidir alcance,
  defesa, acerto ou consequência.

## Contrato

- `recordContactOccurrence` recebe `sourceId`, `targetId` e
  `reactionTriggerId`, todos não vazios e próprios do request.
- Origem e alvo devem ser participantes existentes no encontro iniciado.
- O produtor registra `{ id, kind: "touched", participantId: targetId }` usando
  o reducer único do encontro e retorna o payload emitido.
- O contato não consome standard/move/free/reaction; a ação que estabeleceu o
  contato continua dona do orçamento.
- A operação é pura: estado de entrada, request e participantes não são
  mutados.

## Compatibilidade e limites

- O produtor é uma API aditiva e não altera `EncounterReactionTrigger` para
  incluir origem; `sourceId` é validado no momento da emissão, mas origem,
  distância, instrumento, duração e causa não são persistidos nesta fatia.
- Não há jogada universal de toque, matching semântico, execução automática,
  prioridade, interrupção, janela, expiração, histórico, autorização,
  persistência ou UI.

## Critério de aceite

Um contato validado entre dois participantes registra exatamente uma ocorrência
`touched` para o alvo, preserva o orçamento e pode ser referenciado por reação
posterior. Origem/alvo ausentes, encontro não iniciado, id inválido e
duplicidade falham sem mutação parcial.
