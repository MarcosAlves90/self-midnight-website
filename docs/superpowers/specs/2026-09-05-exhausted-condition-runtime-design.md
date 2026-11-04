# Especificação — Composição de `Exhausted`

## Objetivo

Projetar a consequência de checks da condição `Exhausted` usando as consultas
centrais de `Hindered` e `Impaired`, sem duplicar efeitos nem introduzir a
recuperação por descanso nesta fatia.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, p. 17, define `Fatigued` como `Hindered`. No Cap. 1, p. 18, define
`Exhausted` como `Impaired` e `Hindered`; ambas as regras fazem parte do ciclo
de condições de fadiga.

## Evidência no código

- `HINDERED_CONDITION_IDS` já reconhecia `fatigado`, `fatigued`, `exausto` e
  `exhausted`, então o movimento reduzido já era projetado.
- `IMPAIRED_CONDITION_IDS` reconhecia `impaired` e `bound`, mas não `Exhausted`.
- `collectTemporaryModifiers` é o ponto único que emite a penalidade de –2
  para checks e já contém a precedência genérica de `Disabled`.

## Decisão

1. Criar catálogos explícitos `FATIGUED_CONDITION_IDS` e
   `EXHAUSTED_CONDITION_IDS`, preservando os IDs localizados e originais já
   aceitos pelo movimento.
2. Reutilizar `EXHAUSTED_CONDITION_IDS` em `HINDERED_CONDITION_IDS` e
   `IMPAIRED_CONDITION_IDS`, evitando listas duplicadas.
3. Expor `isFatiguedCondition` e `isExhaustedCondition` pelo barrel público;
   esses predicados documentam a composição sem criar estado derivado.
4. Deixar `Disabled` genérico vencer a penalidade genérica de `Exhausted`, pois
   `Exhausted` entra no mesmo conjunto de `Impaired`.
5. Manter a consulta pura, participant-scoped e sem consumir condições.

## Fora de escopo

- Recuperação de `Fatigued` após uma hora de descanso;
- transição `Exhausted` → `Fatigued`;
- registro automático de fadiga a partir de esforço, dano ou salvamentos;
- variantes específicas de `Impaired`/`Disabled`, `Debilitated`, UI,
  persistência, replay e histórico.

## Critérios de aceite

- `fatigado`/`fatigued` continuam projetando `hindered`.
- `exausto`/`exhausted` projetam `hindered` e um modifier de –2 em checks.
- `Disabled` genérico continua vencendo `Exhausted` no escopo genérico.
- Participantes sem fadiga e consultas com `source` preservam o comportamento
  anterior.
- Catálogos e predicados públicos rejeitam IDs não relacionados.
- Suíte focada, regressão, typecheck, lint, build, Prettier direcionado e
  diff check passam.
