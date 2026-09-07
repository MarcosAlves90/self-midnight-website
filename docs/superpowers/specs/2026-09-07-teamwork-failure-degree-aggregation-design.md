# Design: Teamwork — Aggregate Helper Degrees

## Contexto

`resolveTeamworkCheck` já rola o líder e os ajudantes contra seus alvos, mas
converte cada ajudante diretamente em um bônus e soma esses bônus. Isso não
representa a tabela de Team Checks do livro.

## Fonte normativa

- PDF inglês, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 15:
  uma rolagem que passa ou falha conta como um grau; cada cinco pontos
  completos acima/abaixo da CD acrescentam um grau.
- PDF inglês, Cap. 1, p. 16: os graus individuais de sucesso e falha dos
  ajudantes são somados. Um total de um ou dois graus de sucesso dá `+2`,
  três ou mais dá `+5`; um grau de falha dá `0`, dois ou mais dão `-2`.

## Decisão

- calcular o grau de cada helper pelo `ResolutionResult.degree` já produzido;
- somar os graus assinados dos ajudantes antes de escolher o modificador;
- mapear o total agregado para `+5` quando `>= 3`, `+2` quando `>= 1`, `0`
  quando `-1` ou `0`, e `-2` quando `<= -2`;
- manter `helpers[].bonus` como a faixa individual daquele helper para
  observabilidade e compatibilidade de forma, mas não somá-la para obter o
  modificador final;
- manter `totalHelperBonus` como o modificador único aplicado ao líder e
  preservar o comportamento imutável/sem rolagem extra.

Somar graus assinados é a interpretação operacional de “graus de sucesso (e
falha) são adicionados” quando sucessos e falhas coexistem; os limites
explícitos da tabela continuam determinando o modificador final.

## Critérios de aceitação

1. Um grau de sucesso produz `+2`.
2. Dois graus de sucesso agregados ainda produzem `+2`.
3. Três ou mais graus de sucesso produzem `+5`.
4. Um grau de falha produz `0`.
5. Dois ou mais graus de falha produzem `-2`.
6. Sucesso e falha mistos usam a soma assinada e não somam bônus individuais.
7. A resolução do líder usa o modificador agregado sem rolar novamente.
