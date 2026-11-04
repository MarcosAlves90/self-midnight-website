# Especificação — Runtime de `Impaired`

## Objetivo

Projetar a consequência de `Impaired` nos checks já executados com contexto de
sessão, sem duplicar a regra em cada poder e sem tornar a condição consumível.

## Fonte normativa

O _Mutants & Masterminds Deluxe Hero’s Handbook_, capítulo 1, seção de
condições (pp. 17–19), define `Impaired` como uma penalidade circunstancial de
–2 nos checks. O mesmo capítulo lista `Bound` como uma condição composta por
`Defenseless`, `Immobile` e `Impaired`. Variantes nomeadas, como `Attack
Impaired`, aplicam a penalidade somente ao check indicado; `Disabled` substitui
`Impaired` quando incide sobre os mesmos traits.

## Evidência no código atual

- `CheckModifier` já representa um rótulo e um valor numérico.
- `collectTemporaryModifiers` centraliza a coleta por participante, tipo de
  check e descritores.
- Os executores de salvamento/resistência e efeitos relacionados usam
  `consumeTemporaryModifiersForCheck`, que delega a essa coleta.
- Condições ficam no participante, mas não são projetadas para modificadores;
  `ConditionInstance.components` não possui contrato de escopo de check.

## Decisão

1. Adicionar o identificador serializado compatível `impaired` ao catálogo de
   condições e expor `isImpairedCondition`.
2. Fazer `bound` também satisfazer essa projeção, reutilizando o predicado de
   composição já existente.
3. Fazer `collectTemporaryModifiers` acrescentar um `CheckModifier` de –2 para
   cada condição `Impaired`/`Bound` ativa quando a consulta não está filtrada
   por `source`. O rótulo será o `label` persistido da condição.
4. A projeção será pura e persistente: a chamada de consumo não emitirá evento
   de remoção para a condição.
5. Como o motor ainda não possui um contrato seguro para nomes de variantes ou
   para a precedência de `Disabled`, esses casos permanecem backlog explícito;
   não serão inferidos a partir de `components` ou de traduções não
   confirmadas.

## Invariantes

- Condições não relacionadas continuam fora da coleta.
- Modificadores temporários mantêm ordem, filtros por tipo/descritor e consumo.
- `Impaired` continua ativo após `consumeTemporaryModifiersForCheck`.
- A consulta com `source` mantém a semântica de buscar somente modificadores
  temporários daquela origem.
- Nenhum alvo recebe a penalidade por possuir a condição; somente o
  participante que fará o check é consultado.

## Critérios de aceitação

- O predicado reconhece `impaired` e rejeita `hindered`/`impedido`.
- `collectTemporaryModifiers` projeta –2 para `impaired` e `bound`, junto dos
  modificadores temporários aplicáveis.
- A projeção funciona para cada `CheckKind` já exposto pelo coletor e não
  altera condições nem gera eventos de remoção.
- Testes focados ficam verdes; typecheck, lint, build, Prettier e `diff --check`
  ficam verdes.

## Fora de escopo / próximos gaps

- `Attack Impaired`, `Fighting Impaired`, `Perception Impaired` e demais
  variantes com escopo de trait/check.
- `Disabled` e sua precedência sobre `Impaired`.
- Alteração do modelo de `ConditionInstance` ou migração de aliases localizados.

## Referências

- [[00 Índice - Gaps M&M]]
- [[02 Mapa De Cobertura Atual]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[_Pesquisa - Bound Condition Runtime]]
- [[_Pesquisa - Immobile Action Guard]]
