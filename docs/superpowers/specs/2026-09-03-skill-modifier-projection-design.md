# Projeção única de modificadores de perícia — Design

## Objetivo

Remover da UI a fórmula duplicada de perícias, compartilhando a mesma projeção de modificadores entre o resolvedor contextual e a rolagem informativa do cartão.

## Escopo

- expor uma função pura para projetar atributo, graduações e outros;
- reutilizar a função em `resolveCharacterSkillCheck`;
- fazer `SkillCard` consumir os valores projetados;
- preservar ordem, rótulos e comportamento de uma rolagem sem alvo.

## Fora de escopo

- mostrar CD ou resultado de sucesso/falha no cartão;
- alterar o sistema legado de notificações de dados;
- adicionar estado de campanha, persistência ou regras de circunstância.

## Contrato

```ts
interface SkillModifierProjectionInput {
  skill: Skill;
  attributes: readonly Attribute[];
}

function getCharacterSkillCheckModifiers(
  input: SkillModifierProjectionInput,
): readonly CheckModifier[];
```

## Invariantes

- o atributo é localizado por `skill.attribute`;
- `value` e `others` ausentes valem zero, mas valores presentes devem ser finitos;
- perícia `onlyTrained` sem graduação não produz uma projeção válida;
- nenhum array de entrada é mutado;
- UI e domínio usam os mesmos valores e rótulos.
