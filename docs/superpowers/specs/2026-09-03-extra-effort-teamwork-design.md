# Design — trabalho em equipe com bônus por esforço extra

## Objetivo

Aplicar o benefício `bonus` a um participante específico de um teste de trabalho em equipe, permitindo que o resultado altere apenas a contribuição escolhida.

## Contrato

- `executeExtraEffortTeamwork(session, request, rollD20?)` recebe o benefício e um `CharacterTeamworkCheckRequest`.
- `participant` seleciona `leader` ou um `helper` por índice estável.
- O participante do esforço deve coincidir com o `actorId` selecionado.
- O modificador é anexado apenas ao participante selecionado, em uma nova lista.
- O retorno expõe request, bônus, resolução de equipe e sessão derivada.

## Invariantes

- Líder e ajudantes não selecionados permanecem inalterados.
- O resolvedor de equipe continua responsável por rolagens, bônus de ajuda e líder efetivo.
- Requests, listas, participantes e sessão de entrada permanecem imutáveis.
- Repetição no mesmo `turnKey` e falha do roller não expõem consumo parcial.
- Nenhuma ação de encontro é consumida.

## Fora de escopo

- Bônus simultâneo em vários participantes, autorização, persistência, consequências ou UI.
