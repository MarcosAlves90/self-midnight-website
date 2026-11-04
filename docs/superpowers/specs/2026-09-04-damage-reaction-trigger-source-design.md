# Especificação: dano como fonte de ocorrência de reação

## Problema

O catálogo já descreve `damaged`, mas nenhum produtor o registra. O fluxo
operacional de dano possui um ponto claro após o ataque acertar e a resistência
falhar, porém o resultado atual só devolve a sessão e os eventos de condição.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
  Handbook_, Cap. 6, p. 195: Reaction responde a uma circunstância específica;
  o exemplo mostra Damage acionado quando o personagem é tocado.
- O motor distingue o acerto do ataque da resistência e das consequências. Esta
  fatia usa a falha da resistência como evidência técnica de que o alvo sofreu
  dano, sem inferir uma reação narrativa automaticamente.

## Contrato

- `PowerAttackWithDamageResistanceRequest.damageReactionTriggerId`, quando
  informado, é um id de correlação não vazio para a ocorrência de dano.
- Depois de ataque acertar e `resistance.outcome === "failed"`, o wrapper
  registra `{ id, kind: "damaged", participantId: targetId }` no encontro.
- Miss e resistência bem-sucedida não registram `damaged`.
- O resultado passa a expor `encounter` e `emittedReactionTrigger` quando a
  ocorrência foi criada; o ledger inclui o registro e mantém a imutabilidade da
  entrada.
- Id vazio falha antes dos rollers; id duplicado falha antes do resultado ser
  devolvido, usando o mesmo reducer de encontro.

## Compatibilidade e limites

- A opção é aditiva e opcional; chamadas existentes continuam iguais, com o
  encontro retornado igual ao encontro produzido pelo ataque.
- O evento não contém ainda origem completa, valor de dano, efeito, grau da
  resistência ou causa narrativa; esses dados ficam para o contrato de evento
  comum.
- Não há produtor de `touched`, execução automática, prioridade, interrupção,
  janela, expiração, histórico, autorização, persistência ou UI.

## Critério de aceite

Um ataque de dano acertado com id de ocorrência e resistência falha registra
exatamente um `damaged` associado ao alvo e o disponibiliza para reação
posterior. Miss, resistência, id inválido e duplicidade respeitam os limites
descritos sem criar mutação parcial.
