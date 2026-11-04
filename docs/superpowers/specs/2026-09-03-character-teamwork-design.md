# Auxílio de equipe a partir de fichas — Design

## Objetivo

Adaptar participantes de fichas para o resolvedor de auxílio de equipe,
preservando a identidade dos atores e a composição de cada perícia.

## Escopo

- receber líder e ajudantes com `actorId`, perícia, atributos e circunstâncias;
- reutilizar `getCharacterSkillCheckModifiers` em todos os participantes;
- resolver a ação de equipe com alvo explícito do líder;
- devolver resultados, ids e bônus individual dos ajudantes.

## Fora de escopo

- localizar personagens no repositório ou selecionar automaticamente líder;
- decidir quais participantes podem ajudar ou limitar a equipe;
- aplicar `totalHelperBonus` a outra rolagem;
- persistir evento ou alterar ficha/sessão.

## Contrato

```ts
interface CharacterTeamworkCheckRequest {
  leader: CharacterSkillParticipantRequest;
  helpers: readonly CharacterSkillParticipantRequest[];
  target: CheckTarget;
}

interface CharacterTeamworkCheckResolution {
  request: CharacterTeamworkCheckRequest;
  leader: { actorId: string; skillId: string; check: ResolutionResult };
  helpers: readonly {
    actorId: string;
    skillId: string;
    check: ResolutionResult;
    bonus: number;
  }[];
  totalHelperBonus: number;
}
```

## Invariantes

- todos os participantes são validados e projetados antes da primeira rolagem;
- cada participante preserva `actorId` e `skillId`;
- composição segue atributo + graduações + outros + circunstâncias;
- o núcleo comum decide CD 10 e bônus de auxílio;
- nenhuma ficha, lista ou target é mutado.
