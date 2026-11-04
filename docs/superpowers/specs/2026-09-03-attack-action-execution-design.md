# Execução de ataque no encontro — Design

## Objetivo

Compor a resolução pura de um ataque com o orçamento de ações do participante ativo de um encontro.

## Escopo

- resolver `AttackRequest` uma vez;
- consumir um `EncounterActionType` explicitamente informado quando a resolução for válida;
- exigir que o atacante seja o participante ativo por meio de `applyEncounterEvent`;
- retornar a resolução e o novo `EncounterState` sem mutar entradas.

## Fora de escopo

- dano, resistência, Aflição, condições ou alteração de `SessionState`;
- inferir ação a partir de `Power`/efeito;
- manobras, reações, ações extras, pontos heroicos, UI, Firebase ou persistência.

## Contrato proposto

```ts
interface AttackExecutionRequest {
  attack: AttackRequest;
  actionType: EncounterActionType;
}

function executeAttack(
  encounter: EncounterState,
  request: AttackExecutionRequest,
  rollD20?: D20Roller,
): AttackExecutionResult;
```

O ataque é resolvido antes do consumo para que requests inválidos ou rollers inválidos não consumam ação. Um ataque que resulta em `miss` continua consumindo a ação declarada.

## Invariantes

- uma chamada faz uma rolagem e no máximo um `spend-action`;
- o participante deve ser o ativo e o encontro deve estar iniciado;
- o tipo de ação não é inferido nem duplicado;
- `resolveAttack` e `applyEncounterEvent` permanecem fontes únicas de suas regras.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 8, pp. 177–181, organiza ações dentro do turno e ataques como ações do conflito. Esta fatia deixa a categoria de ação explícita para não generalizar ações especiais sem validar o efeito.
