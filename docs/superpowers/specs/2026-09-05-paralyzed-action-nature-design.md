# Design: Natureza física ou mental da ação para Paralyzed

## Fonte normativa

- PDF primário em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 1, p. 18: `Paralyzed` combina `Defenseless`, `Immobile` e `physically stunned`; o personagem permanece consciente e pode realizar ações puramente mentais que não envolvam movimento físico.
- A mesma seção explica que condições combinadas são conjuntos de condições básicas que podem ser resolvidas individualmente. Esta fatia usa apenas a regra específica de ação de `Paralyzed`; não cria um decompositor genérico.

## Problema

O motor já projeta `Paralyzed` como `Immobile`, bloqueando `move`, mas a API de consumo de ações não distingue uma ação física de uma ação mental. Com isso, uma chamada não consegue expressar nem verificar a exceção normativa: ações puramente mentais continuam possíveis, enquanto ações com qualquer movimento físico devem ser recusadas.

## Contrato

- `EncounterActionNature` aceita somente `physical` ou `mental`.
- `EncounterEvent` de `spend-action` e as requests de ataque e salvamento podem carregar `actionNature` opcional; quando presente, o valor é preservado no evento retornado.
- O guard rejeita uma ação `physical` quando o participante possui uma instância com alias `paralisado` ou `paralyzed`, antes de rolar, gastar saldo ou mutar o encontro.
- O guard aceita uma ação `mental` para um participante `Paralyzed`, desde que as demais restrições da sessão permitam a ação.
- A natureza omitida mantém compatibilidade com chamadas legadas. Ela não é inferida a partir de `actionType`; a ausência é registrada como uma limitação de classificação, não como autorização normativa de uma ação física.
- `Immobile`, `Bound` e demais condições continuam usando somente a projeção de movimento existente. Uma ação física comum não será bloqueada apenas por ser física quando a condição não for `Paralyzed`.
- Valores inválidos são rejeitados antes de qualquer resolução ou mutação.

## Decisão

Colocar o tipo e o campo opcional no contrato de `encounter-state`, porque a natureza pertence ao evento de ação e precisa sobreviver ao ledger/replay. O guard de `combat-actions` consulta o predicado dedicado `isParalyzedCondition` e recebe a natureza explicitamente. Não haverá heurística baseada em `standard`, `free` ou outro tipo de ação: salvamentos, poderes e outras operações podem ser mentais ou físicas conforme o efeito.

## Critérios de aceite

- Os aliases português e inglês são reconhecidos por catálogo/predicado público.
- Ações físicas explícitas são rejeitadas para ambos os aliases sem chamar roller nem consumir saldo.
- Ações mentais explícitas são aceitas para ambos os aliases e preservam `actionNature` no evento.
- `move` continua sendo rejeitado para `Paralyzed` mesmo sem classificação, pelo guard de `Immobile` já existente.
- Uma condição apenas `Immobile` não sofre overblocking para uma ação física que não seja `move`.
- Ataque e salvamento validam e propagam `actionNature` até o guard e o evento.
- Eventos diretos de `spend-action` também rejeitam natureza inválida.
- Ações legadas sem natureza continuam compatíveis e a limitação fica registrada no backlog.

## Fora de escopo

- Inferir a natureza de cada poder, ataque, salvamento, perícia ou ação da UI.
- Bloquear toda chamada sem `actionNature` enquanto o catálogo de operações não estiver classificado.
- Modelar sentidos, alcance, origem, geometria, resistência, persistência, histórico narrativo ou UI.
- Transformar `Paralyzed` em árvore genérica de componentes.

## Links

- [[_Pesquisa - Paralyzed Action Nature]]
- [[_Pesquisa - Immobile Action Guard]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[10 Backlog Priorizado - Plataforma M&M]]
