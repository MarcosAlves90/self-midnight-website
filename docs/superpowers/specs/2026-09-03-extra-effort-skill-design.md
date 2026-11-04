# Design — perícia com bônus por esforço extra

## Objetivo

Conectar o benefício `bonus` a uma perícia de personagem real, reutilizando a projeção atual de atributos, graduações, outros modificadores e circunstâncias.

## Contrato

- `executeExtraEffortSkill(session, request, rollD20?)` recebe o benefício e um `CharacterSkillCheckRequest`.
- O `checkKind` do esforço deve ser `pericia`.
- `participantId` identifica o personagem que realiza a perícia e deve coincidir com o participante do esforço.
- O modificador contextual é acrescentado ao campo `modifiers` da perícia em uma nova lista.
- O retorno expõe request, bônus, resolução da perícia e sessão derivada.

## Invariantes

- A entrada permanece imutável, incluindo a lista de modificadores da perícia.
- Repetição no mesmo `turnKey` é rejeitada pelo agregado de sessão antes de uma nova rolagem.
- Falha do roller não expõe a sessão intermediária consumida.
- A projeção de personagem continua sob responsabilidade de `resolveCharacterSkillCheck`; a composição não duplica suas regras.

## Fora de escopo

- Consumo de ação do encontro para perícias.
- Perícias opostas, trabalho em equipe, maestria ou modos fixos.
- Persistência, autorização do roller, consequências e UI.
