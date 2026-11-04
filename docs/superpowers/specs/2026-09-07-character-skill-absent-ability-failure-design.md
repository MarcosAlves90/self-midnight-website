# Especificação — falha automática em skill checks de personagem

## Fonte normativa

O PDF inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
Handbook_, Capítulo 3, p. 109, determina que uma criatura sem uma habilidade
falha automaticamente qualquer check que requeira essa habilidade.

## Contrato

Adicionar `resolveCharacterSkillCheckOutcome(request, rollD20?)`, sem mudar o
retorno legado de `resolveCharacterSkillCheck`:

```ts
type CharacterSkillCheckOutcome =
  | { kind: "resolved"; result: CharacterSkillCheckResolution }
  | {
      kind: "automatic-failure";
      request: CharacterSkillCheckRequest;
      skill: SkillCheckRequest;
      requiredAbilityId: AbilityId;
      outcome: "failure";
      explanation: string;
    };
```

O novo caller constrói os mesmos modificadores e target do check normal. Se a
habilidade associada explicitamente ao skill estiver em `session` como
`absentAbilities`, retorna `automatic-failure` antes de chamar `rollD20`. Sem
sessão, participante, mapeamento canônico ou ausência explícita, delega ao
resolver legado e retorna `resolved`.

## Compatibilidade e invariantes

- `resolveCharacterSkillCheck` e seus tipos existentes não mudam;
- o resultado automático não contém d20, total, grau ou margem fictícios;
- a entrada e a sessão permanecem imutáveis;
- somente `Skill.attribute` — a referência de regra do skill — é mapeado por
  `getAbilityIdFromTraitId`; labels e ranks não participam da decisão.

## Fora de escopo

- modos routine/choose-one/choose-twenty/mastery/teamwork/opposed;
- salvamentos, ataques e checks genéricos;
- alterar `ResolutionResult`, `CheckRequest` ou `rollCheck`;
- inferir a habilidade requerida por nome/label do skill.
