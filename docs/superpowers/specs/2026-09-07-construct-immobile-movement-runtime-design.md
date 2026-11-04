# Design: bloqueio de movimento para Construct imóvel

## Problema

O PDF define que um Construct sem Strength e Agility não pode mover-se nem
exercer força, embora possa usar Dexterity para controles remotos (Cap. 7,
p. 231). O perfil e o registro já carregam `FOR/AGI` como habilidades ausentes,
mas a consulta de movimento só projetava condições e habilidades debilitadas.
Assim, um Construct registrado como `immobile-intellect` ainda poderia passar
pela guarda de ação de movimento.

## Decisão

- A consulta existente `getSessionMovementRestriction` tratará exatamente o par
  ausente `FOR` + `AGI` como `immobile`.
- `consumeEncounterAction` continuará sendo o único caller de gasto de ação;
  sua guarda existente bloqueará apenas `move`, preservando ações não
  classificadas como movimento e a possibilidade de ações manuais com
  Dexterity.
- Nenhum bloqueio genérico de `physical` será inferido nesta fatia: “exercer
  força”, ataque, poder e controle remoto precisam de contratos de capacidade
  mais específicos.

## Invariantes

1. O par completo `FOR/AGI` ausente é necessário; uma ausência isolada não
   inventa imobilidade.
2. Condições `Immobile` e habilidades debilitadas existentes preservam a
   precedência e o comportamento atual.
3. O bloqueio ocorre antes de `applyEncounterEvent`, sem consumir orçamento.
4. A consulta não muta `SessionState`.

## Fora de escopo

- força, ataques, poderes, controles remotos ou ação física genérica;
- compra de habilidades ausentes a partir de rank –5;
- UI de encontro, persistência, Firebase, owner/GM e fichas de exemplo;
- mudar o contrato de `EncounterEvent`.

## Validação

- RED: adicionar casos de sessão com os dois IDs ausentes e um caso de ação de
  movimento que falhe sem mutar o encontro.
- GREEN: reutilizar `hasSessionAbsentAbility` na projeção central e manter o
  executor existente.
- Regressão: `session-state`, `combat-actions`, Construct e suíte completa.
