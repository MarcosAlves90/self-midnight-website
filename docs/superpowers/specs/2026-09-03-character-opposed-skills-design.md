# Teste oposto de perícias a partir de fichas — Design

## Objetivo

Adaptar duas perícias já selecionadas em fichas para o resolvedor de oposição, mantendo identidade dos atores e a composição mecânica de cada lado.

## Escopo

- receber ator, rótulo, perícia hidratada, atributos e circunstâncias de cada lado;
- reutilizar `getCharacterSkillCheckModifiers` para atributo, graduações, outros e treinamento;
- delegar rolagens e desempates a `resolveOpposedCheck`;
- devolver `actorId`, `skillId` e resultado detalhado dos dois lados.

## Fora de escopo

- localizar fichas por id ou carregar dados do repositório;
- comparar `CharacterDocument` inteiro ou persistir evento;
- inferir qual perícia se opõe a outra;
- alterar regras de oposição, rotina, equipe ou consequência.

## Contrato

```ts
interface CharacterOpposedSkillSideRequest {
  actorId: string;
  label: string;
  skill: Skill;
  attributes: readonly Attribute[];
  modifiers?: readonly CheckModifier[];
}

interface CharacterOpposedSkillCheckRequest {
  first: CharacterOpposedSkillSideRequest;
  second: CharacterOpposedSkillSideRequest;
}
```

O resultado mantém `request`, identifica os dois atores/perícias e reutiliza os resultados recíprocos e o desempate produzidos pelo núcleo.

## Invariantes

- ambos os lados usam `kind: "pericia"`;
- treinamento, referências e valores inválidos falham antes de qualquer roller;
- circunstâncias são preservadas após os modificadores derivados;
- o núcleo controla exatamente duas rolagens, ou três em empate completo;
- nenhum objeto de ficha é mutado.
