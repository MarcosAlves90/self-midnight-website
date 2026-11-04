# Especificação — Runtime parcial de Bound

## Objetivo

Projetar `Bound` como uma condição composta no runtime de sessão, entregando
somente as consequências que já têm contratos confiáveis no motor: defesa ativa
zerada e ausência de ação explícita de movimento.

## Fonte normativa

O PDF primário em inglês, Capítulo 1, seção de Combined Conditions (pp. 17–19),
define `Bound` como:

- `Defenseless`;
- `Immobile`;
- `Impaired`.

`Defenseless` zera os bônus de defesas ativas e torna possível um ataque de
rotina; `Immobile` impede movimento, embora não elimine todas as ações. A regra
de `Impaired` impõe –2 em testes, podendo ser limitada a testes específicos.

## Evidência no código atual

- `getActiveDefenseCondition` já centraliza a precedência
  `indefeso > vulneravel` e alimenta defesa, alvo de ataque e Defensive Roll.
- `getSessionMovementRestriction` já centraliza a projeção `immobile`, e o
  guard de ações já rejeita `actionType: "move"` para ela.
- `ConditionInstance` aceita IDs livres e o estado não possui catálogo geral
  de condições compostas.
- Não há contrato para escopo de `Impaired`, valor de –2 ou sua aplicação a
  todos os testes; conectar `Bound` a esse comportamento seria especulativo.

## Decisões de design

1. Adicionar um único catálogo explícito com o ID de compatibilidade inglês
   `bound`; não inventar um alias em português sem evidência do produto.
2. Expor `isBoundCondition` e reutilizá-lo nas projeções que precisam conhecer
   a composição.
3. Reutilizar `IMMOBILE_CONDITION_IDS` para que `Bound` também passe pelo guard
   central de `move`.
4. Tratar `Bound` como `indefeso` na projeção de defesa ativa, preservando
   precedência independentemente da ordem do ledger.
5. Não projetar `Stunned`, `Unaware` ou penalidade de testes: eles não fazem
   parte da composição do livro e o motor não tem o contrato de `Impaired`.
6. Nenhuma condição derivada é persistida; as consequências são somente
   consultas puras do estado existente.

## Invariantes

- `bound` reduz defesas ativas a zero e desativa Defensive Roll.
- `bound` impede `move`, mas não bloqueia por si só `standard`, `full`, `free`
  ou `reaction`.
- `bound` não torna o participante inconsciente nem genericamente atordoado.
- `indefeso` continua vencendo qualquer condição vulnerável na ordem do ledger.
- Estado, eventos, objetos de entrada e participantes não relacionados não são
  mutados.

## Critérios de aceitação

- O catálogo e o barrel exportam `bound`/`isBoundCondition`.
- A projeção de defesa trata `bound` como `indefeso` para Aparar e Esquiva e
  mantém os demais valores.
- O guard central rejeita `move` para `bound` e permite os outros tipos válidos.
- Defensive Roll fica inativo para `bound`.
- A suíte, typecheck, lint, build, Prettier e diff check passam.

## Limites e próximos gaps

Esta fatia não resolve a penalidade de `Impaired`, aliases localizados,
remoção/recuperação, origem automática de `Bound`, amarras ancoradas,
geometria, persistência, replay ou UI. O ID localizado deverá ser definido por
um catálogo de produto ou evidência documental antes de ser adicionado.

## Referências

- [[_Pesquisa - Immobile Action Guard]]
- [[_Pesquisa - Session Movement Condition Runtime]]
- [[_Pesquisa - Surprised Condition Runtime]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]
