# Múltiplas consequências de salvamento — Design

## Objetivo

Aplicar uma lista explícita de consequências de um salvamento falho, preservando a validação e a transição única de `SessionState` sem duplicar o adaptador singular.

## Escopo

- aceitar uma lista de `SavingThrowConsequence`;
- aplicar cada consequência em ordem sobre um estado local;
- retornar todos os `SessionEvent`s na mesma ordem e o estado final;
- manter salvamento resistido como no-op;
- não expor transições parciais quando uma consequência posterior falhar.

## Fora de escopo

- escolher consequências por `Power`, grau, rank ou tabela de efeito;
- substituir condições, resolver resistência/dano ou criar log durável;
- alterar o contrato singular, UI, Firebase, persistência ou sincronização.

## Contrato proposto

```ts
function applySavingThrowConsequences(
  state: SessionState,
  resolution: SavingThrowResolution,
  consequences: readonly SavingThrowConsequence[],
): SavingThrowConsequencesResult;
```

As consequências são processadas em ordem. A entrada `state` nunca é mutada; em erro, nenhuma cópia intermediária é retornada.

## Invariantes

- a lista não é vazia e cada item usa a mesma validação do adaptador singular;
- uma resistência retorna `events: []`, `changed: false` e o mesmo estado;
- uma falha retorna um evento por consequência válida;
- `applySavingThrowConsequence` continua fonte única da regra de cada evento.
