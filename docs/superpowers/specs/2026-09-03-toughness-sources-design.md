# Especificação — Fontes adicionais de Toughness

## Contexto

O motor já projeta Resistência a partir de Vigor e pontos investidos e já usa
essa projeção em salvamentos e dano. Porém, a ficha também pode obter
Toughness de Protection e Defensive Roll, e essas fontes ainda não chegam ao
valor usado pelos checks.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 5, p. 135, e Cap. 6, p. 174.
- `Defensive Roll` concede bônus de Toughness igual aos seus graus, mas é uma
  defesa ativa e perde o bônus quando o personagem está Vulnerável ou
  Indefeso.
- `Protection` concede +1 de Toughness por graduação; sua forma padrão é
  permanente. A variante sustentada exige um estado ativo que o modelo de
  sessão ainda não possui.

## Objetivo

Criar uma projeção explícita de Toughness que componha Stamina, investimento
de Resistência, perdas de Vigor, Protection permanente e Defensive Roll ativo.
Consumidores de salvamento e dano devem reutilizar essa projeção.

## Contrato

```ts
interface CharacterToughnessProjectionInput {
  attributes: readonly Pick<Attribute, "id" | "value">[];
  defenses?: CharacterDocument["defenses"];
  powers?: readonly Power[];
  advantages?: readonly AdvantageInstance[];
  session?: SessionState;
  participantId?: string;
}

interface CharacterToughnessProjection {
  base: ProjectedCharacterDefense;
  protection: number;
  defensiveRoll: number;
  defensiveRollActive: boolean;
  total: number;
}
```

Invariantes:

- `base.total` vem exclusivamente de `projectCharacterDefenses`.
- Protection conta apenas quando o perfil do efeito `protecao` é permanente;
  poderes alternativos e efeitos sustentados não são presumidos ativos.
- Defensive Roll usa apenas a vantagem canônica `rolamento_defensivo` e é
  suprimido pelos IDs de sessão `vulneravel` ou `indefeso`.
- Graduação de efeito usa `getPowerEffectProfile`, respeitando
  `effectOptions[effectId].rank`.
- Ausência de poderes/vantagens preserva a projeção anterior.

## Fora de escopo

- Criar um estado de ativação para Protection sustentada.
- Inferir Toughness de objetos, equipamento, outros poderes ou condições não
  representadas explicitamente.
- Alterar limites de Power Level ou reescrever o editor de defesas.

## Critérios de aceite

1. Protection permanente soma sua graduação à Toughness.
2. Defensive Roll soma seus graus quando ativo.
3. Vulnerável/Indefeso removem apenas o bônus de Defensive Roll.
4. VIG enfraquecida reduz a base compartilhada.
5. Salvamentos e dano consomem a projeção, mantendo requests legados.
6. Protection sustentada não é contada sem estado de ativação.
7. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.
