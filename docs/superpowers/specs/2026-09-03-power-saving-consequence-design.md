# Poder de salvamento com consequência — Design

## Objetivo

Compor o uso de um poder de salvamento com a aplicação explícita de sua consequência em `SessionState`, fechando o fluxo ação → salvamento → estado.

## Escopo

- executar `PowerSavingThrowUseRequest` no encontro;
- receber `SavingThrowConsequence` explícita;
- aplicar a consequência sobre o resultado de salvamento usando `applySavingThrowConsequence`;
- retornar os resultados de uso e consequência sem mutar encontro, sessão ou poder.

## Fora de escopo

- escolher consequência por nome, categoria, rank, CD ou descrição;
- tabela automática de Aflição, dano/resistência, cura, contra-ataque, efeitos alternativos ou sustentados;
- persistência, sincronização, UI, Firebase, autorização ou log durável.

## Contrato proposto

```ts
interface PowerSavingThrowWithConsequenceRequest {
  use: PowerSavingThrowUseRequest;
  consequence: SavingThrowConsequence;
}

function executePowerSavingThrowWithConsequence(
  encounter: EncounterState,
  session: SessionState,
  request: PowerSavingThrowWithConsequenceRequest,
  rollD20?: D20Roller,
): PowerSavingThrowWithConsequenceResult;
```

O encontro é atualizado pelo uso da ação. A sessão só é alterada quando o salvamento falha e a consequência explícita é aplicável; resistência preserva a sessão.

## Invariantes

- resolução, consumo de ação e aplicação de consequência continuam delegados aos módulos existentes;
- erro de validação não retorna transição parcial e as entradas permanecem intactas;
- uma chamada faz no máximo uma rolagem, um consumo e um evento de sessão;
- a consequência mantém o alvo do salvamento.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 6, pp. 89–150, e Cap. 8, pp. 177–194, separam uso do poder, salvamento e resultado no conflito. A consequência específica depende do efeito e permanece declarada nesta fatia.
