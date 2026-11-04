# Design — ação completa no encontro

## Objetivo

Representar a ação completa de Mutantes & Malfeitores no orçamento do encontro, consumindo simultaneamente uma ação padrão e uma ação de movimento.

## Contrato

- `EncounterActionType` passa a aceitar `full`.
- `consumeEncounterAction(..., "full")` emite um marcador de ação completa e retorna o encontro com padrão e movimento decrementados.
- O evento `spend-action` com `full` aplica a mesma transição diretamente no agregado.
- Ataques e salvamentos podem declarar `actionType: "full"` por meio do validador de ações de turno.

## Invariantes

- A ação completa exige saldo positivo nos dois componentes.
- Falha por falta de qualquer componente não decrementa o outro.
- Reação continua fora do turno; livre continua sem consumir saldo; ações padrão/movimento preservam o comportamento anterior.
- O orçamento nunca fica negativo e o estado recebido permanece imutável.

## Fora de escopo

- Converter ação completa em ações menores.
- Conceder ação completa como benefício de esforço extra.
- Alterar a estrutura persistida de `ActionBudget` ou UI.
