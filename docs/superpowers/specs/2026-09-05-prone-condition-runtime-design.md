# Especificação — Runtime de `Prone`

## Objetivo

Projetar a aplicação dos modificadores de ataque da condição `Prone` em usos
de poderes que tenham alcance classificável, preservando a projeção existente
de movimento como `Hindered`.

## Fonte normativa

O _Mutants & Masterminds Deluxe Hero’s Handbook_, capítulo 1, seção de
condições combinadas (p. 18), define que:

- um personagem `Prone` sofre –5 em testes de ataque corpo a corpo;
- oponentes recebem +5 em ataques corpo a corpo contra ele;
- oponentes sofrem –5 em ataques à distância contra ele;
- `Prone` também é `Hindered`;
- levantar-se de `Prone` é uma ação de movimento.

## Evidência no código atual

- `HINDERED_CONDITION_IDS` já reconhece `caido` e `prone`, portanto a redução
  de movimento já está coberta.
- `PowerEffectProfile.range` diferencia `perto` e `distancia`.
- `executePowerAttack` já recebe `SessionState`, `actorId` e `targetId`, mas
  encaminha somente os modificadores fornecidos pelo chamador.
- `AttackRequest` não possui um campo próprio de alcance; o executor de poder
  é o ponto seguro onde o perfil do efeito fornece esse contexto.

## Decisão

1. Expor no domínio de sessão um catálogo/predicado de `Prone` reutilizável,
   sem duplicar os aliases já usados pela projeção de `Hindered`.
2. Expor uma função pura que recebe atacante, alvo e uma categoria explícita
   (`close`, `ranged` ou `other`) e retorna os modificadores circunstanciais
   correspondentes.
3. Fazer `executePowerAttack` mapear somente `perto` para `close` e
   `distancia` para `ranged`; os demais alcances ficam em `other`.
4. Acrescentar os modificadores derivados aos modificadores do ataque sem
   consumir ou alterar condições da sessão.
5. Usar no máximo um modificador por lado da relação, mesmo que o estado tenha
   instâncias duplicadas da mesma condição.

## Invariantes

- `Prone` continua implicando `Hindered` para movimento.
- Ataques sem sessão mantêm exatamente o comportamento anterior.
- Ataques sem alcance classificável não recebem modificadores de `Prone`.
- A ordem preserva primeiro os modificadores fornecidos pelo chamador e depois
  os derivados da sessão.
- A chamada é pura: nenhuma condição ou ação é consumida pelo cálculo.
- Se atacante e alvo estiverem caídos, os modificadores de ambos os lados são
  aplicados separadamente, conforme a relação descrita no livro.

## Critérios de aceitação

- O catálogo reconhece `caido` e `prone` e o predicado rejeita `hindered`.
- Ataque `close` de personagem caído recebe –5.
- Ataque `close` contra alvo caído recebe +5.
- Ataque `ranged` contra alvo caído recebe –5.
- Ataque `ranged` de personagem caído não recebe penalidade adicional.
- `executePowerAttack` integra os modificadores nos ranges `perto` e
  `distancia`, sem alterar a sessão.
- Testes focados, suíte completa, typecheck, lint, build, Prettier direcionado
  e `git diff --check` passam.

## Fora de escopo / próximos gaps

- Cobertura geométrica, linha de visão e a interpretação de `total cover` para
  ataques à distância; o motor atual não possui esse contrato espacial.
- A operação explícita de levantar-se, além do fato de a ação de movimento já
  existir no orçamento de ações.
- Variantes de `Prone` e condições de sentidos.

## Referências

- [[00 Índice - Gaps M&M]]
- [[02 Mapa De Cobertura Atual]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[_Pesquisa - Impaired Condition Runtime]]
- [[_Pesquisa - Bound Condition Runtime]]
