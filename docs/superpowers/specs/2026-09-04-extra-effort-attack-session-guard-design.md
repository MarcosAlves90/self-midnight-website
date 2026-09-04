# Especificação: propagar restrições de sessão nos ataques por Esforço Extra

## Problema

Os executores `executeExtraEffortAttack` e
`executeExtraEffortPowerStuntAttack` derivam uma nova sessão ao registrar o
Esforço Extra, mas chamam os motores de ataque sem encaminhar essa sessão. Com
isso, o motor de ação não consegue aplicar as restrições de `Tonto` e
`Atordoado` nesses caminhos compostos.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, Cap. 1, pp. 17–19: Tonto limita o
  personagem a ações livres e uma única ação padrão por turno; Atordoado não
  pode realizar ações, inclusive livres; Esforço Extra é uma ação livre.
- O código já centraliza essas regras em `executeAttack(..., session?)` e em
  `getSessionActionRestriction`.

## Contrato

- `executeExtraEffortAttack` passa `bonus.session` ao executor de ataque.
- `executeExtraEffortPowerStuntAttack` passa `power.session` ao executor de
  ataque de poder.
- Os motores de ataque e salvamento fazem o preflight da restrição de ação
  antes da rolagem, reutilizando o mesmo predicado do consumo posterior.
- Ataques `move` e `full` continuam rejeitados para Tonto; qualquer ação é
  rejeitada para Atordoado.
- A rejeição ocorre antes de rolar ou expor o consumo do Esforço Extra; os
  estados de entrada continuam imutáveis.
- Participantes sem essas condições mantêm o resultado atual.

## Fora de escopo

- Alterar salvamentos ou checks que não consomem ação.
- Alterar a regra do Esforço Extra, os eventos de sessão ou a API pública dos
  executores de ataque.
- Modelar gatilhos de reação, UI, persistência ou autorização.

## Critério de aceite

Os dois caminhos de ataque composto consultam a mesma sessão que foi derivada
ao consumir Esforço Extra e não permitem contornar as restrições de ação.
