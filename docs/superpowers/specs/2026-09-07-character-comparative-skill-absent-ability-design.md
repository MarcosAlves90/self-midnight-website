# Design: Character Comparative Skill — Absent Ability

## Fonte normativa

- PDF inglês, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 15:
  Comparison Checks comparam os ranks apropriados, sem sorte; o maior rank
  vence e ranks iguais usam a resolução de empate descrita.
- PDF inglês, Cap. 3, p. 109: uma habilidade ausente falha automaticamente
  qualquer check que a requeira.

## Evidência atual

`resolveCharacterComparativeSkillCheck` compara o rank da perícia, aplica
debilitação de sessão e delega ao resolver genérico; igualdade pode chamar o
roller para o tie-break. Não há preflight de Absent Ability.

## Decisão e incerteza

Adicionar `resolveCharacterComparativeSkillCheckOutcome` como wrapper, sem
alterar o resolver legado:

- sem ausência, retornar `resolved` com a comparação existente e seu tie-break;
- uma ausência, retornar `automatic-failure` para o lado ausente e vitória
  determinística do outro, sem rank sintético ou roller;
- duas ausências, retornar `winner: "none"`, sem comparação numérica ou roller;
- preservar request, sessão e ranking legado por imutabilidade.

O livro chama esse subsistema de Comparison Checks e não diz literalmente que
Absent Ability se aplica a ele. Aplicar a regra de falha automática ao lado
cuja perícia depende da habilidade é uma inferência conservadora do motor,
registrada no outcome e separada do resolver legado para permitir revisão
futura sem quebra de contrato.

## Critérios de aceitação

1. Primeiro lado ausente vence o segundo sem chamar o roller.
2. Segundo lado ausente dá vitória ao primeiro sem chamar o roller.
3. Dois lados ausentes retornam `none` e duas falhas.
4. Nenhuma ausência preserva ranks, empate e tie-break do resolver atual.
5. Barrel, request e sessão permanecem compatíveis e imutáveis.
