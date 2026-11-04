# Consequências de salvamento — Design

## Objetivo

Conectar o resultado de um salvamento ao `SessionState` sem duplicar a matemática de `check-resolution` e sem presumir uma fórmula de poder que ainda não está modelada.

## Escopo

- aceitar um `SavingThrowResolution` já produzido por `combat-resolution`;
- aceitar uma consequência explícita de dano, fadiga ou condição;
- aplicar a consequência somente quando o salvamento falhar;
- retornar a consequência como evento auditável, o novo estado e o indicador de mudança;
- rejeitar alvo de condição divergente do alvo do salvamento;
- manter estado e resolução sem mutação.

## Fora de escopo

- calcular CD, rank, dano ou estágio a partir de `Power`;
- escolher automaticamente a consequência pelo grau;
- regras de resistência, dano, Aflição, natural 1/20, manobras ou contra-ataques;
- consumo de ação, pontos heroicos, UI, Firebase, persistência ou sincronização.

## Contrato proposto

```ts
type SavingThrowConsequence =
  | { kind: "damage"; amount: number; source?: string }
  | { kind: "fatigue"; amount: number; source?: string }
  | { kind: "condition"; condition: ConditionInstance };

function applySavingThrowConsequence(
  state: SessionState,
  resolution: SavingThrowResolution,
  consequence: SavingThrowConsequence,
): SavingThrowConsequenceResult;
```

`resisted` retorna o mesmo estado, `changed: false` e `event: null`. `failed` traduz a consequência para um único `SessionEvent` e delega a aplicação para `applySessionEvent`.

## Invariantes

- uma chamada gera no máximo um evento e não faz rolagem;
- toda consequência de dano/fadiga usa valor inteiro positivo;
- condição aplicada pertence ao `targetId` do salvamento;
- a fonte de verdade da transição continua sendo `session-state`;
- falhas de validação acontecem antes de alterar o estado.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 1, pp. 17–20, e Cap. 8, pp. 182–194, descreve que resultados de resistência/salvamento conduzem a efeitos temporários como dano, fadiga e condições. A fórmula específica depende do efeito e permanece deliberadamente explícita nesta fatia.
