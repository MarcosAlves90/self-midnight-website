# Dispatcher discriminado de uso de poder — Design

## Objetivo

Oferecer uma entrada única e explícita para executar um uso de poder de ataque ou de salvamento, mantendo os resolvedores especializados como fontes únicas de validação, rolagem e consumo de ação.

## Escopo

- aceitar um `PowerUseRequest` discriminado por `kind`;
- delegar `attack` para `executePowerAttack`;
- delegar `saving-throw` para `executePowerSavingThrow`;
- retornar o resultado especializado com a mesma informação de auditoria;
- rejeitar kind ausente ou desconhecido antes da rolagem.

## Fora de escopo

- inferir a operação por categoria, nome, descrição ou ação do efeito;
- substituir os contratos especializados de ataque/salvamento;
- aplicar consequências de salvamento ou alterar a API plural já existente;
- criar regras de CD, resistência, dano, Aflição, alternativas ou persistência.

## Contrato proposto

```ts
type PowerUseRequest =
  | (PowerAttackUseRequest & { kind: "attack" })
  | (PowerSavingThrowUseRequest & { kind: "saving-throw" });

type PowerUseResult =
  | (PowerAttackUseResult & { kind: "attack" })
  | (PowerSavingThrowUseResult & { kind: "saving-throw" });

function executePowerUse(
  encounter: EncounterState,
  request: PowerUseRequest,
  rollD20?: D20Roller,
): PowerUseResult;
```

O dispatcher só escolhe o adaptador pela união discriminada. Toda regra específica permanece nos módulos especializados.

## Invariantes

- `kind` é próprio e deve ser `attack` ou `saving-throw`;
- cada uso realiza no máximo a rolagem e o consumo definidos pelo adaptador delegado;
- o resultado mantém `powerId`, `effectId`, perfil efetivo e resolução especializada;
- a entrada é encaminhada sem mutação;
- uma operação inválida não chama o roller.
