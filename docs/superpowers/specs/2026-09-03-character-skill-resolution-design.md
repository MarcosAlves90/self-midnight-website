# Teste de perícia a partir da ficha — Design

## Objetivo

Montar um teste de perícia a partir dos dados já hidratados de uma ficha, tornando explícita a composição `atributo + graduações + outros` antes de delegar a rolagem ao motor comum.

## Escopo

- localizar a perícia e o atributo pelo id/atributo declarado;
- validar valores finitos e referências existentes;
- bloquear perícias `onlyTrained` sem graduação;
- criar modificadores nomeados e preservar modificadores circunstanciais fornecidos pelo chamador;
- reutilizar `resolveSkillCheck` para uma única rolagem determinística.

## Fora de escopo

- alterar o catálogo editorial de perícias;
- aplicar regras de rotina, testes opostos ou políticas de campanha;
- persistir resultado ou atualizar sessão/UI;
- inferir circunstâncias a partir de texto da perícia.

## Contrato

```ts
interface CharacterSkillCheckRequest {
  skillId: string;
  skills: readonly Skill[];
  attributes: readonly Attribute[];
  target: CheckTarget;
  modifiers?: readonly CheckModifier[];
}

interface CharacterSkillCheckResolution {
  request: CharacterSkillCheckRequest;
  skill: SkillCheckResolution;
}

function resolveCharacterSkillCheck(
  request: CharacterSkillCheckRequest,
  rollD20?: D20Roller,
): CharacterSkillCheckResolution;
```

O resultado mantém a request original e o teste já resolvido. Os modificadores derivados usam os rótulos do atributo, da perícia e `Outros`; circunstâncias são anexadas depois deles, na ordem recebida.

## Invariantes

- perícia e atributo referenciados devem existir;
- `onlyTrained` exige `value > 0`;
- valores de atributo, graduação, outros e circunstância devem ser finitos;
- a mesma rolagem é usada pelo adaptador e pelo resolvedor comum;
- requests e listas de entrada não são mutadas.
