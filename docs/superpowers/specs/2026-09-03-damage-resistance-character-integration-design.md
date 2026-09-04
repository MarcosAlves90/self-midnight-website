# Especificação — Integração da resistência a dano com a ficha

## Contexto

`executePowerAttackWithDamageResistance` já possui a sessão, o alvo e os
modificadores temporários, mas exige que o caller forneça manualmente o valor
de Resistência. Isso permite que a ficha e o estado transitório se afastem do
valor usado na rolagem contra dano.

## Fonte normativa primária

- [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 1, p. 16; Cap. 3, pp. 108–110.
- Uma resistance check pode resistir dano e usa d20 + a defesa apropriada +
  modificadores contra a CD do perigo.
- Toughness é a defesa baseada em Stamina para resistir dano direto; a ficha
  fornece o valor base e os pontos investidos, enquanto a sessão pode aplicar
  a perda transitória de `Weaken`.

## Objetivo

Permitir que o executor de ataque com resistência receba uma ficha opcional e
projete automaticamente `Resistência` antes dos modificadores manuais e dos
temporários consumíveis, sem alterar a CD de dano nem requests legados.

## Contrato

```ts
interface PowerAttackWithDamageResistanceRequest {
  use: PowerAttackUseRequest;
  resistanceModifiers: readonly CheckModifier[];
  targetCharacter?: {
    attributes: readonly Pick<Attribute, "id" | "value">[];
    defenses?: CharacterDocument["defenses"];
  };
  moribundFortitudeModifiers?: readonly CheckModifier[];
}
```

Invariantes:

- `targetCharacter` usa `use.targetId` para associar a ficha ao participante
  da sessão.
- A ordem dos modificadores da resistência é: ficha, caller, temporários.
- A CD continua derivada do rank do efeito de dano exatamente como antes.
- Sem ficha, os modificadores manuais e o resultado legado permanecem.
- A entrada não é mutada; a sessão continua sendo a fonte da saída consumida.

## Fora de escopo

- Recalcular rank do poder ou CD de dano.
- Inferir Toughness de poderes, vantagens, objetos ou condições sem contrato
  específico.
- Alterar o executor de ataque sem resistência ou a seleção de salvamento na
  UI.
- Transformar o valor manual de Resistência em pontos investidos fora do
  contrato já usado pela projeção de defesas.

## Critérios de aceite

1. Um ataque acertado com ficha usa o valor efetivo de Resistência da ficha.
2. `Weaken` em Vigor reduz a resistência projetada sem alterar a ficha.
3. Modificadores manuais e temporários continuam presentes e consumíveis.
4. Requests sem ficha preservam o comportamento atual.
5. Misses não consomem temporários nem exigem projeção de ficha.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.
