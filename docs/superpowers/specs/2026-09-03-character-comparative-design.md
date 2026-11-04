# Teste comparativo de perícias a partir de fichas — Design

## Objetivo

Adaptar as graduações de duas perícias de fichas para o teste comparativo,
preservando a identidade dos participantes.

## Fonte normativa

- `LIVRO — Cap. 1, p. 14:` uma comparação mede apenas a capacidade relevante,
  sem fator sorte; o personagem com maior graduação vence.
- `LIVRO — Cap. 1, p. 14:` graduações iguais usam um d20 para cada personagem.

## Escopo

- receber duas perícias hidratadas com `actorId` e rótulo explícitos;
- usar `Skill.value` como graduação comparável;
- delegar decisão e desempate ao `resolveComparativeCheck`;
- devolver ids, graduações, vencedor e eventual empate de d20.

## Fora de escopo

- incluir atributo, `others`, circunstâncias, esforço extra ou manobras;
- localizar fichas ou perícias no repositório;
- escolher automaticamente a perícia comparada;
- persistir evento ou alterar ficha/sessão.

## Invariantes

- valores ausentes de graduação significam zero;
- valores de graduação inválidos falham antes de qualquer roller;
- graduações diferentes não consomem aleatoriedade;
- identidade de ator e perícia é preservada;
- nenhuma ficha ou request é mutada.
