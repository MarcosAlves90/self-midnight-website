# Nova tentativa heroica melhorada — Design

## Objetivo

Completar a regra específica da nova tentativa com ponto heroico: conservar o melhor resultado e elevar uma segunda rolagem de 1–10 para 11–20.

## Regra e evidência

- `LIVRO — Cap. 1, pp. 20–22:` um ponto heroico permite repetir uma rolagem feita pelo jogador e ficar com o melhor resultado; na segunda rolagem, resultados de 1 a 10 recebem +10, enquanto 11 a 20 permanecem iguais.
- A regra depende de uma autorização narrativa sobre o momento do gasto; essa decisão não será inferida pelo motor.

## Escopo

- aplicar a melhoria somente em `executeHeroPointReroll`;
- registrar o d20 bruto da segunda tentativa;
- resolver o d20 efetivo como `max(d20 inicial, d20 bruto ajustado)`;
- manter o reroll genérico sem ponto heroico inalterado;
- rejeitar d20 bruto inválido antes de publicar estado consumido.

## Fora de escopo

- permitir reroll de rolagem do mestre ou de outro jogador;
- decidir se o mestre já anunciou o resultado;
- múltiplos gastos, inspiração, edição de cena, recuperação ou UI;
- histórico persistido e sincronização.

## Invariantes

- roller é consultado uma vez;
- d20 bruto de 1–10 vira bruto + 10; d20 bruto de 11–20 não muda;
- o d20 efetivo nunca é menor que o d20 inicial;
- sucesso consome exatamente um ponto; erro não expõe estado consumido;
- a tentativa anterior e o d20 bruto permanecem auditáveis.
