# Especificação — Runtime genérico de `Disabled`

## Objetivo

Projetar a consequência genérica de `Disabled` no resolvedor de checks de
sessão, preservando o coletor central de modifiers e sem fingir que variantes
com escopo específico já têm suporte.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, p. 17, define `Disabled` como uma penalidade circunstancial de –5 em
checks. Quando o efeito se aplica apenas a checks específicos, o nome da
condição identifica esse escopo, como `Attack Disabled`, `Fighting Disabled`
ou `Perception Disabled`. A mesma página determina que `Debilitated` supera
`Disabled` e que `Disabled` supera `Impaired` quando incidem sobre os mesmos
traços.

## Evidência no código

- `ConditionInstance.conditionId` é aberto e o ledger já persiste condições.
- `collectTemporaryModifiers` é a consulta central consumida pelos fluxos de
  check, salvamento e ataque; hoje ele projeta apenas `Impaired`/`Bound` como
  –2 genérico.
- O modelo não possui um campo de escopo de checks para variantes nomeadas.

## Decisão

1. Criar `DISABLED_CONDITION_IDS = ["disabled"]` e
   `isDisabledCondition` no catálogo de implicações.
2. Fazer o coletor emitir –5 para cada `Disabled` genérico do participante.
3. Quando houver `Disabled` genérico, não emitir os modifiers genéricos de
   `Impaired`/`Bound`, representando a precedência entre condições que cobrem
   o mesmo conjunto de checks.
4. Preservar a ordem dos modifiers `Disabled` persistidos e a consulta por
   `source`, que continua limitada aos modifiers temporários explícitos.
5. Não interpretar `components`, `label` ou nomes compostos como escopo
   específico; variantes precisam de um contrato próprio.

## Fora de escopo

- `Debilitated` e suas regras de habilidade;
- `Attack Disabled`, `Fighting Disabled`, `Perception Disabled` e outras
  variantes nomeadas;
- produtores automáticos, recuperação, duração, persistência, replay e UI;
- empilhar ou deduplicar condições idênticas além do comportamento existente;
- qualquer alteração em bônus permanentes do build.

## Critérios de aceite

- `disabled` produz `{ value: -5 }` em qualquer `CheckKind` genérico.
- `disabled` e `impaired` juntos produzem somente a penalidade de `Disabled`
  para o escopo genérico.
- Um participante sem `Disabled` mantém o comportamento atual de `Impaired`
  e `Bound`.
- A consulta com `source` continua sem incluir condições derivadas.
- O predicado rejeita IDs desconhecidos e valores não string.
- Suíte focada, regressão, typecheck, lint, build, Prettier direcionado e
  diff check passam.
