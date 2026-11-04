# Design — perícia oposta com bônus por esforço extra

## Objetivo

Aplicar o benefício `bonus` a um único lado de um teste de perícia oposto, preservando o oponente e o desempate do resolvedor central.

## Contrato

- `executeExtraEffortOpposedSkill(session, request, rollD20?)` recebe o benefício e um `CharacterOpposedSkillCheckRequest`.
- `side` informa se o bônus pertence ao lado `first` ou `second`.
- O participante do esforço deve ser o `actorId` do lado escolhido.
- O modificador é anexado apenas aos modificadores do lado escolhido, em uma nova lista.
- O retorno expõe request, bônus, resolução oposta e sessão derivada.

## Invariantes

- O lado não escolhido não recebe o modificador.
- O resolvedor oposto continua responsável por rolagens, comparação e desempate.
- Requests, lados, modificadores e sessão de entrada permanecem imutáveis.
- Repetição no mesmo `turnKey` e falha do roller não expõem consumo parcial.
- Nenhuma ação de encontro é consumida.

## Fora de escopo

- Bônus simultâneo nos dois lados, trabalho em equipe, testes comparativos ou consequências.
- Persistência, autorização, histórico e UI.
