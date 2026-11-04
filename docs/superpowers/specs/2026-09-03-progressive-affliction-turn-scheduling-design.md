# Design: agendamento de manutenção de Aflição Progressiva

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte e problema

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link) define no Cap. 6, p. 149 que a falha do salvamento de uma Aflição Progressiva aumenta o efeito em um grau no início da próxima rodada do alvo. O motor já possuía o executor puro, mas `advanceEncounterTurn` ainda não o chamava no limite de turno correto.

## Decisão

Adicionar ao orquestrador um agendamento explícito para a transição atual:

- `progressiveAfflictionSaves` é indexado pelo alvo e contém requests já devidos no início daquele turno;
- somente os requests do novo `activeParticipantId` são executados, depois da expiração de durações e antes dos checks de Moribundo;
- o resultado expõe todas as manutenções executadas, preservando seus eventos e estados intermediários;
- uma função opcional injeta rolagem determinística nos testes e no chamador;
- nenhuma ação é consumida e nenhum poder é descoberto implicitamente no catálogo.

O chamador continua responsável por fornecer o request na virada correta do alvo. Isso evita que o orquestrador confunda uma condição aplicada durante a rodada com uma manutenção já vencida, pois a sessão atual ainda não persiste o instante de aplicação da condição.

## Invariantes

1. Requests de alvos que não iniciaram seu turno não rolam nem alteram sessão.
2. A transição é imutável e mantém a ordem dos eventos do executor.
3. A agenda inválida é rejeitada antes do encontro avançar.
4. O agendamento não altera orçamento de ações.
5. O caminho de Moribundo e o comportamento sem agenda permanecem inalterados.

## Não objetivos

- Inferir automaticamente quando uma condição foi aplicada.
- Persistir agenda, replay, autorização ou histórico.
- Agendar manutenção de Enfraquecer ou recuperação do terceiro grau.
