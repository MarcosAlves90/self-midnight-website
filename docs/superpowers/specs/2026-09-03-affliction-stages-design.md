# Estágios de Aflição — Design

## Objetivo

Interpretar o grau negativo de um salvamento falho usando uma tabela declarativa de estágios e aplicar a condição correspondente em `SessionState`.

## Escopo

- receber `SavingThrowResolution` já calculado;
- aceitar estágios com limiar de falha e `ConditionInstance` explícito;
- escolher o maior limiar não superior ao grau de falha;
- reutilizar `applySavingThrowConsequence` para validar alvo e aplicar o evento;
- retornar o estágio selecionado, evento e estado sem mutação.

## Fora de escopo

- decidir automaticamente as três condições do livro;
- calcular CD, rank ou grau;
- aplicar simultaneamente várias condições, dano ou fadiga;
- resistência, recuperação, progressão de estágio persistido, UI, Firebase ou encontro.

## Contrato proposto

```ts
interface AfflictionStage {
  failureDegree: number;
  condition: ConditionInstance;
}

function applyAfflictionStage(
  state: SessionState,
  resolution: SavingThrowResolution,
  stages: readonly AfflictionStage[],
): AfflictionStageResult;
```

Um grau de falha `-1` seleciona o estágio `failureDegree: 1`; graus maiores selecionam o último limiar alcançado. Um salvamento resistido retorna no-op e nenhum estágio.

## Invariantes

- limiares são inteiros positivos, únicos e ordenados pelo algoritmo, não pela ordem de entrada;
- a condição selecionada pertence ao alvo do salvamento;
- resolução e estado não são mutados;
- a matemática continua em `check-resolution` e a transição em `session-state`.

## Evidência e incerteza

`Mutantes e Malfeitores 3e`, Cap. 6 (efeitos) e Cap. 8 (salvamentos e condições), trata Aflição como efeito com condições associadas a graus de falha. Esta fatia implementa somente a tabela explícita; os estágios concretos e seus detalhes devem ser conferidos no PDF antes de virarem catálogo padrão.
