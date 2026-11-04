# Perfil efetivo de efeito de poder — Design

## Objetivo

Centralizar a leitura dos campos mecânicos efetivos de um efeito de `Power`, evitando que validação de limite e execução de uso interpretem `effectOptions` de formas diferentes.

## Escopo

- localizar e validar um efeito por ID;
- projetar `rank`, `action`, `range` e `duration` efetivos;
- usar os overrides específicos do efeito quando presentes;
- manter opções desconhecidas intactas e fora da semântica do perfil;
- reutilizar o perfil em `power-validation` e nas pontes de `power-uses`.

## Fora de escopo

- calcular custo, CD, dano, resistência ou consequências;
- inferir regras de nome, descrição, categoria ou descritores;
- mapear ações de construção para orçamento de encontro;
- alterar o formato persistido de `Power` ou remover extensões desconhecidas.

## Contrato proposto

```ts
interface PowerEffectProfile {
  effectId: string;
  effect: Effect;
  rank: number;
  action: ActionType;
  range: RangeType;
  duration: DurationType;
}

function getPowerEffectProfile(
  power: Power,
  effectId: string,
): PowerEffectProfile;
```

O perfil é uma projeção pura. Os campos não sobrescritos vêm do efeito ou do poder; campos de `EffectOptions` sem semântica conhecida não participam da projeção.

## Invariantes

- `power.id`, `power.effects`, IDs e unicidade continuam validados;
- graduação efetiva e `power.rank` são inteiros não negativos;
- overrides mecânicos presentes precisam usar valores válidos dos respectivos catálogos;
- o efeito retornado é o mesmo item validado, sem mutação;
- `getPowerEffect` continua disponível para consumidores que só precisam localizar o efeito.
