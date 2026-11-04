# Skill Mastery — Design

## Objetivo

Representar a autorização de usar um teste de rotina sob pressão quando a
perícia está explicitamente dominada.

## Fonte normativa

- `LIVRO — Cap. 1, p. 14:` Skill Mastery permite fazer testes de rotina com a
  perícia escolhida mesmo sob pressão.
- `LIVRO — Cap. 1, p. 14:` Skill Mastery é focada; cada perícia dominada é uma
  escolha separada.

## Escopo

- receber uma lista explícita de `skillIds` dominadas;
- autorizar somente a perícia da request que aparece nessa lista;
- reutilizar o cálculo de rotina, com d20 efetivo 10;
- marcar o modo como `skill-mastery` para a UI/histórico distinguir a causa.

## Fora de escopo

- interpretar `AdvantageInstance.extension` ou escolher perícias na UI;
- validar treinamento usando ficha completa;
- decidir se a cena realmente está sob pressão;
- persistir vantagem, gasto de recurso ou evento.

## Invariantes

- perícia não dominada falha antes de qualquer cálculo;
- nenhuma operação consulta aleatoriedade;
- o d20 efetivo é sempre 10;
- a request e a lista de domínio não são mutadas;
- o cálculo é idêntico ao teste de rotina já existente.
