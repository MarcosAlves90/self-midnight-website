# Design: semântica das habilidades ausentes de Construct

## Problema

`constructProfile` já preserva a escolha estrutural da ficha, mas a camada de
sessão recebe `absentAbilities` separadamente. Sem uma projeção explícita, um
caller pode registrar um Construct sem transferir para o encontro as ausências
que já são exigidas pelo perfil.

## Fonte normativa

O PDF inglês _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 7,
pp. 231–232, define:

- sem Intellect e Presence, o Construct é um automaton, imune a Will e a
  perícias de interação, e falha automaticamente checks que exigem essas
  habilidades;
- sem Strength e Agility, o Construct é um intelecto imóvel, não se move, não
  exerce força e falha automaticamente checks de Strength/Agility;
- a ficha continua sendo um personagem completo.

## Decisão

Adicionar `getConstructAbilitySemantics(profile)` ao módulo `constructs`. A
função é pura, não muta sessão e retorna `undefined` para um perfil inválido.
Para perfil válido, retorna:

```ts
{
  mode: "automaton" | "immobile-intellect",
  absentAbilityIds: readonly AbilityId[],
  automaticFailureAbilityIds: readonly AbilityId[],
  interactionSkills: "immune" | "available",
  movement: "available" | "immobile",
  physicalActions: "available" | "unavailable",
}
```

O mapeamento usa os IDs canônicos existentes: Strength → `FOR`, Agility →
`AGI`, Intellect → `INT` e Presence → `PRE`. O caller de sessão continua
responsável por passar `absentAbilityIds` a `register-participant`; esta fatia
não altera `SessionState`, não cria condições e não executa ações.

## Fora de escopo

- aplicar automaticamente o perfil durante o registro de participante;
- criar imunidades, condições, ações ou mensagens de combate;
- comprar habilidades ausentes em -5 e +1 rank/2 pontos;
- comando, owner/GM, Summon, Toughness, dano ou reparo;
- migrar atributos ou substituir `CharacterDocument`.

## Invariantes

1. `intellect-presence` sempre produz `automaton`, `INT/PRE` ausentes e
   interação imune.
2. `strength-agility` sempre produz `immobile-intellect`, `FOR/AGI` ausentes,
   movimento imóvel e ações físicas indisponíveis.
3. Os arrays retornados não expõem estado mutável compartilhado.
4. Perfil inválido não gera semântica operacional.

## Validação

- RED: módulo/contrato inexistente e casos dos dois pares.
- GREEN: helper, barrel público e testes de imutabilidade/invalidade.
- Regressão: sessão, defesa, resolução de salvamento e suíte completa.
