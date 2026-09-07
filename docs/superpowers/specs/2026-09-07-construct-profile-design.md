# Design: perfil estrutural mínimo de Construct

## Contexto

O PDF inglês define Construct como um personagem completo que pode agir por
conta própria, e não como Device ou Equipment (Cap. 7, p. 231). O site possui
fichas de personagem e poderes, mas não marca quando uma ficha representa um
Construct nem preserva suas exceções estruturais.

## Decisão

Adicionar `constructProfile` opcional à ficha e ao `midnight.character-pack`:

- `kind: "construct"`;
- `absentAbilities: "intellect-presence" | "strength-agility"`;
- `noStamina: true`;
- `fortitudeImmunity: true`.

O perfil é metadata de regra da ficha. Os atributos, defesas e poderes
continuam sendo dados independentes e a importação não altera seus valores para
simular uma habilidade ausente.

## Invariantes

- A ficha pode omitir o perfil para manter compatibilidade com personagens
  legados e personagens comuns.
- Quando presente, o par ausente é exatamente um dos dois pares do livro.
- `noStamina` e `fortitudeImmunity` devem ser explicitamente `true`.
- O perfil não transforma Construct em asset, Device ou efeito Summon.

## Fora de escopo

- Criação/edição de uma ficha filha, vínculo owner/GM, autoridade e autonomia.
- Regras de PL, compra de habilidades ausentes, custos de pontos, poderes,
  tamanho, Toughness, iniciativa e ações.
- Immunity/Will/interação derivadas automaticamente, dano, reparo,
  Regeneration e comando em cena.

## Fonte primária

- PDF inglês, Cap. 7, p. 231: Construct é personagem completo e não tem
  Stamina; imunidade a Fortitude e um dos pares de habilidades ausente.
- PDF inglês, Cap. 7, p. 232: habilidades ausentes, Toughness, poderes,
  tamanho, perícias, vantagens e comando; esses subcontratos permanecem para
  fatias posteriores.
