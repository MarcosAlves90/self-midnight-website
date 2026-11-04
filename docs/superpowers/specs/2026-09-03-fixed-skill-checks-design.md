# Testes fixos de perícia — Design

## Objetivo

Representar “escolher 1” e “escolher 20” como operações determinísticas,
com a mesma resolução de perícia da rolagem normal.

## Fonte normativa

- `LIVRO — Cap. 1, p. 10:` escolher 1 é permitido quando o bônus total é pelo
  menos CD−1; o resultado usa o mínimo, como se o d20 mostrasse 1.
- `LIVRO — Cap. 1, p. 10:` escolher 20 exige tempo à vontade e ausência de
  penalidade ou consequência por falha; o resultado usa d20 20.

## Escopo

- adicionar operações explícitas para d20 efetivo 1 e 20;
- impor a elegibilidade mecânica de escolher 1;
- marcar o modo no resultado;
- reutilizar validação, margem, grau e explicação de `resolveSkillCheck`.

## Fora de escopo

- decidir se há tempo, pressão, penalidade ou consequência na ficção;
- aplicar escolher 1/20 a ataques, salvamentos ou poderes;
- modelar tentativa de novo, persistência ou UI.

## Invariantes

- nenhuma operação consulta aleatoriedade;
- escolher 1 falha antes do cálculo se `modifierTotal < target - 1`;
- escolher 20 usa d20 efetivo 20;
- o chamador decide quando a política narrativa permite a operação;
- request e dados aninhados não são mutados.
