# Design — Maestria de perícia com esforço extra

## Objetivo

Conectar o benefício `bonus` a um teste de perícia com Maestria, mantendo o modo fixo de Maestria centralizado no resolvedor existente.

## Contrato

- `executeExtraEffortSkillMastery(session, request)` recebe o benefício e um `CharacterSkillMasteryCheckRequest`.
- O `checkKind` do esforço deve ser `pericia`.
- `participantId` identifica o personagem que realiza a perícia e deve coincidir com o participante do esforço.
- O modificador contextual é inserido nos modificadores da perícia interna em uma nova lista.
- O retorno expõe request, bônus, resolução de Maestria e sessão derivada.

## Invariantes

- O resolvedor de Maestria continua escolhendo o resultado fixo de 10; a composição não duplica essa regra.
- A entrada permanece imutável, incluindo a perícia interna e a lista de ids com Maestria.
- Repetição no mesmo `turnKey` é rejeitada pelo agregado de sessão.
- Falha de projeção ou Maestria não expõe a sessão intermediária consumida.
- Nenhuma ação de encontro é consumida.

## Fora de escopo

- Conversão entre Maestria e rotina, escolha de 1/20 ou rolagem livre.
- Persistência, autorização, consequências ou UI.
