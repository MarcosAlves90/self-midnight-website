# Especificação: guarda de ação para Atordoado

## Problema

O estado de sessão já identifica Tonto, mas a condição Atordoado aplicada pela
Aflição ainda não impede o participante de gastar ações no motor de encontro.

## Contrato

- Atordoado é representado por atordoado e pelo alias legado stunned.
- Atordoado tem prioridade sobre Tonto, refletindo que Stunned supersedes
  Dazed.
- Um participante Atordoado não pode consumir standard, move, full, free ou
  reaction.
- A rejeição acontece antes da criação/aplicação do evento spend-action.
- Chamadas sem sessão e participantes sem a condição preservam o contrato
  anterior.

## Evidência normativa

O PDF primário em inglês de Mutants & Masterminds, Cap. 1, p. 17, diz que
Stunned supersedes Dazed; na p. 18, diz que um personagem Stunned não pode
realizar qualquer ação, incluindo ações livres.

## Fora de escopo

Remoção automática por duração, recuperação, conversão/concessão de ações,
reações de poderes e indicadores de UI continuam como fatias próprias.
