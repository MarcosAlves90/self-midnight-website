# Especificação — Catálogos centrais de `Dazed` e `Stunned`

## Objetivo

Remover a duplicação dos aliases de `Dazed` e `Stunned` no restritor de ações,
colocando catálogo e predicado no mesmo módulo de implicações de condições já
usado pelas demais projeções de sessão.

## Fonte normativa

O PDF primário em inglês, _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, p. 17, define `Dazed` como livre + uma ação padrão por turno e
`Stunned` como incapaz de realizar ações. Na p. 18, `Staggered` é descrito como
`Dazed + Hindered` e `Stunned` supera `Dazed`.

## Evidência no código

- `session-action-restriction.ts` mantém `STUNNED_CONDITION_IDS` e
  `DAZED_CONDITION_IDS` como constantes privadas.
- O módulo já centraliza catálogos e predicados para condições de movimento,
  checks, defesa e consciência.
- A consulta também compõe `Surprised`, `Asleep` e condições incapacitantes;
  essa precedência deve permanecer inalterada.

## Decisão

1. Adicionar `DAZED_CONDITION_IDS` e `STUNNED_CONDITION_IDS` a
   `condition-implications.ts`.
2. Expor `isDazedCondition` e `isStunnedCondition` com a mesma validação
   defensiva dos predicados existentes.
3. Fazer `getSessionActionRestriction` consumir os predicados centrais, sem
   mudar o tipo de retorno nem a precedência `stunned` > `dazed`.
4. Expor catálogos/predicados pelo barrel público e cobrir esse contrato.
5. Não inferir `Stunned` a partir de condições compostas nesta fatia; a
   composição existente continua explícita no restritor.

## Fora de escopo

- novas regras de ações, reações ou troca de ações;
- persistência, eventos, duração, recuperação ou UI;
- normalização de todos os nomes de condições do produto;
- alteração da interpretação de `Asleep`, `Surprised`, `Incapacitated` ou
  `Paralyzed`.

## Critérios de aceite

- aliases existentes continuam produzindo exatamente as mesmas restrições;
- catálogos e predicados são reutilizáveis pelo domínio e pelo barrel;
- `Stunned` continua vencendo `Dazed`;
- IDs não relacionados e valores não textuais são rejeitados pelos predicados;
- testes focados, regressão, typecheck, lint, build, Prettier e diff check
  passam.
