# Testes fixos de perícia a partir de fichas — Design

## Objetivo

Aplicar escolher 1, escolher 10 e escolher 20 à composição de perícia de uma
ficha, sem duplicar a regra de atributo, graduações e outros bônus.

## Escopo

- reutilizar a composição contextual de `CharacterSkillCheckRequest`;
- expor adaptadores de rotina, escolher 1 e escolher 20;
- preservar request da ficha e resultado detalhado da operação;
- delegar elegibilidade e d20 fixo ao módulo de perícias.

## Fora de escopo

- decidir tempo, pressão, penalidade, consequência ou Skill Mastery;
- localizar fichas no repositório ou alterar UI/sessão;
- aplicar as políticas a ataques, salvamentos ou poderes.

## Invariantes

- composição de todos os modos é atributo + graduações + outros + circunstâncias;
- nenhuma operação usa aleatoriedade;
- escolher 1 conserva a pré-condição bônus ≥ CD−1;
- referências e treinamento inválidos falham antes do cálculo;
- nenhuma ficha ou request é mutada.
