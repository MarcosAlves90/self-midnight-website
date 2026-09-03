# Design — velocidade por esforço extra

## Objetivo

Representar o benefício `speed` como uma graduação de velocidade derivada, com aumento de +1 até o início do próximo turno.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 20: o benefício aumenta a graduação de velocidade do herói em +1 até o início de seu próximo turno.

## Contrato

- `executeExtraEffortSpeed(session, request)` recebe a graduação atual e retorna a graduação efetiva `currentRank + 1`.
- O retorno declara `expires: "start-of-next-turn"` e registra `use-extra-effort` com benefício `speed`.
- A graduação é um valor derivado para a resolução atual; não há mutação de `CharacterDocument` nem novo campo persistido.

## Invariantes

- A graduação atual é um inteiro não negativo.
- O uso é limitado a uma vez por `turnKey`.
- A sessão e o request de entrada permanecem imutáveis.

## Fora de escopo

- Converter graduação em metros/quadrados.
- Alterar permanentemente a ficha ou outros tipos de deslocamento.
- Modelar corrida ou testes de Atletismo.
