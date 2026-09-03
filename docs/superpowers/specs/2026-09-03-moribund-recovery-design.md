# Especificação — Fortitude de Moribundo

## Contexto

O circuito de Dano já cria e escala a condição `moribundo`, mas a sessão ainda não possui uma operação para resolver a verificação imediata/periódica de Fortitude nem para acumular graus de falha até a morte.

## Regra de referência

- Ao receber `moribundo`, o personagem faz imediatamente um teste de Fortitude contra CD 15.
- Um grau de sucesso não muda a condição; dois graus de sucesso estabilizam e removem `moribundo`.
- Em caso de falha, os graus de falha são acumulados; três graus de falha no total tornam o personagem `morto`.
- Enquanto continuar Moribundo, o personagem pode repetir o teste a cada rodada.

## Contrato

Criar `executeMoribundFortitudeCheck(session, request, rollD20)`:

- `request` contém `participantId` e modificadores explícitos de Fortitude;
- a operação exige uma condição `moribundo` no participante;
- a CD é fixa em 15 e usa `fortitude`;
- o retorno distingue `continues`, `stabilized` e `dead`, além da resolução e eventos;
- a condição guarda `failureDegrees` para continuidade entre rodadas.

## Invariantes

- Participante ausente ou sem Moribundo falha antes da rolagem.
- Sucesso de um grau mantém sessão e não publica evento.
- Sucesso de dois graus remove apenas a instância Moribundo selecionada.
- Falhas abaixo de três graus atualizam somente o contador da instância, sem alterar a identidade.
- Ao atingir três graus, a instância é substituída por `morto` permanente.
- Requests, estado e condições de entrada permanecem imutáveis.

## Fora de escopo

- Teste de Tratamento de outro personagem, Cura, Ressurreição e estabilização automática por UI.
- Agendamento escondido dentro do avanço de turno/rodada.
- Log persistido, autorização, sincronização e interface.
