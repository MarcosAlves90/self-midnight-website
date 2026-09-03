# Design — força por esforço extra

## Objetivo

Representar o benefício `strength` como uma graduação de Força derivada, com aumento de +1 até o início do próximo turno.

## Fonte normativa

- Mutantes & Malfeitores 3ª edição, Capítulo 1, seção “Esforço Extra”, p. 20: o benefício aumenta a graduação de Força do herói em +1 até o início de seu próximo turno.

## Contrato

- `executeExtraEffortStrength(session, request)` recebe a graduação atual e retorna `effectiveRank = currentRank + 1`.
- O retorno declara `expires: "start-of-next-turn"` e registra `use-extra-effort` com benefício `strength`.
- A graduação pode ser negativa; a operação aceita qualquer inteiro finito e não altera a ficha persistida.

## Invariantes

- O uso é limitado a uma vez por `turnKey`.
- A graduação atual é validada antes de consumir esforço.
- A sessão e o request de entrada permanecem imutáveis.

## Fora de escopo

- Derivar dano desarmado, distância de arremesso ou capacidade de carga.
- Alterar permanentemente o atributo Força.
- Integrar o valor a uma resolução de ataque ou manobra.
