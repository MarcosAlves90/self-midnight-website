# Design — transição de turno com estado de sessão

## Objetivo

Fechar a fronteira entre o agregado do encontro e o estado de sessão para que o início do próximo turno aplique a fadiga pendente de esforço extra e o avanço de duração em rodadas, sem duplicar a lógica de nenhum agregado.

## Contrato

- `advanceEncounterTurn(encounter, session)` chama o evento `advance-turn` do encontro.
- Se o novo personagem ativo tiver fadiga pendente, a operação aplica `apply-extra-effort-fatigue` ao estado de sessão.
- Quando o avanço inicia uma nova rodada, a operação chama `advanceSessionDurations` uma vez; durações de cena e até recuperação continuam sendo controladas pelas operações próprias.
- O resultado expõe `encounter`, `session`, `activeParticipantId`, `fatigueApplied` e `roundAdvanced`.

## Invariantes

- O encontro continua sendo a fonte da verdade para ordem, rodada e orçamento de ações.
- O estado de sessão continua sendo a fonte da verdade para fadiga e durações.
- Estados de entrada nunca são mutados.
- A fadiga é aplicada apenas no início do próximo turno do próprio personagem, não no turno de outro participante.
- Um estado de sessão parcial não impede a troca de turno quando o personagem ativo ainda não possui estado de sessão.
- Uma falha do encontro não produz resultado parcial.

## Fora de escopo

- Criar automaticamente fichas de sessão para todos os participantes.
- Transformar fadiga em condição derivada ou implementar novas consequências.
- Persistência, sincronização, autorização ou UI.
