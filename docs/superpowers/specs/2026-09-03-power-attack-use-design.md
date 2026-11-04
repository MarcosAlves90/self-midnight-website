# Uso de poder de ataque — Design

## Objetivo

Transformar um `Power` existente em uma execução de ataque no encontro por meio de uma regra mecânica explícita.

## Escopo

- localizar o efeito indicado dentro de `Power.effects`;
- exigir `effectId`, alvo, modificadores, defesa e categoria de ação fornecidos pelo chamador;
- construir um `AttackRequest` e delegar para `executeAttack`;
- preservar identificação do poder/efeito no resultado sem alterar o `Power`.

## Fora de escopo

- inferir ação, CD, rank, dano, resistência ou condição a partir de nome/descrição/categoria;
- usar `effectOptions` como schema mecânico;
- salvamentos, poderes não ofensivos, efeitos alternativos, contra-ataque, sustentação, UI, Firebase ou persistência.

## Contrato proposto

```ts
interface PowerAttackRule {
  effectId: string;
  actionType: EncounterActionType;
}

interface PowerAttackUseRequest {
  power: Power;
  actorId: string;
  targetId: string;
  rule: PowerAttackRule;
  modifiers: readonly CheckModifier[];
  targetDefense: CheckTarget & { kind: "defesa" };
}
```

`executePowerAttack` valida o vínculo entre regra e efeito, cria o request de combate e delega toda resolução/ação a `executeAttack`.

## Invariantes

- o efeito precisa existir no `Power` e os IDs não podem estar vazios;
- a ação é a da regra explícita, nunca a de `Effect.action` por inferência;
- uma chamada faz uma resolução e um consumo de ação;
- `Power`, encontro e requests não são mutados.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 6, pp. 89–150, separa composição de poderes de resolução do efeito; Cap. 8, pp. 177–181, coloca a ação no turno. Esta fatia implementa somente o vínculo explícito entre build e ataque.
