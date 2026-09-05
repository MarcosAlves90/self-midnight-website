# Especificação — Runtime de `Restrained`

## Objetivo

Projetar as consequências básicas de `Restrained` nas projeções de movimento
e defesa já existentes, sem inventar a origem ou a ancoragem das restrições.

## Fonte normativa

O _Mutants & Masterminds Deluxe Hero’s Handbook_, capítulo 1, seção de
condições combinadas (p. 18), define `Restrained` como `Hindered` e
`Vulnerable`. Se as restrições estiverem ancoradas a um objeto imóvel, a
condição é `Immobile` em vez de `Hindered`; se outro personagem restringe o
alvo, ele é `Immobile`, mas pode ser movido pelo personagem que o restringe.

## Evidência no código atual

- `getSessionMovementRestriction` centraliza as consequências `normal`,
  `hindered` e `immobile`.
- `getActiveDefenseCondition` centraliza `Vulnerable`/`Defenseless`, e a
  projeção de Toughness usa essa consulta para desativar Defensive Roll.
- `ConditionInstance` não possui campo de ancoragem nem operação de mover um
  personagem restrito.
- O ID `restrained` não participava de nenhuma projeção; aliases localizados
  não foram confirmados no código.

## Decisão

1. Adicionar `RESTRAINED_CONDITION_IDS` com somente o ID fonte-compatível
   `restrained` e expor `isRestrainedCondition`.
2. Reutilizar o catálogo de `Hindered`, fazendo `restrained` projetar
   `hindered` por padrão.
3. Fazer `getActiveDefenseCondition` tratar `restrained` como `vulnerable`,
   preservando a precedência de `indefeso`.
4. Deixar a variante ancorada ser expressa por uma condição `immobile`
   explícita no estado até existir um contrato de ancoragem; essa composição
   já faz `immobile` prevalecer sobre `hindered`.
5. Não criar comportamento de deslocamento por outro personagem, origem
   automática, alias localizado ou condição derivada.

## Invariantes

- `Restrained` sem `Immobile` explícito resulta em `hindered` e `vulnerable`.
- `Immobile` explícito continua prevalecendo sobre qualquer `hindered`.
- `Indefenseless`/`Defenseless` continua prevalecendo sobre `Vulnerable`.
- Defensive Roll permanece desativado quando a defesa ativa é vulnerável.
- Consultas não mutam o ledger nem criam condições derivadas.

## Critérios de aceitação

- O catálogo reconhece `restrained` e o predicado rejeita aliases não
  confirmados.
- Movimento projeta `hindered` para `restrained` e `immobile` quando ambos
  estão explicitamente presentes.
- Defesas ativas são reduzidas à metade, arredondando para cima.
- Defensive Roll é desativado para `restrained`.
- `indefeso` vence quando coexistir com `restrained`.
- Testes focados, suíte completa, typecheck, lint, build, Prettier direcionado
  e `git diff --check` passam.

## Fora de escopo / próximos gaps

- Campo de ancoragem e distinção serializada entre objeto imóvel e outro
  personagem.
- Operação de mover um personagem `Restrained` por quem o restringe.
- Origem automática, remoção, recuperação, sentidos, cobertura e UI.

## Referências

- [[00 Índice - Gaps M&M]]
- [[02 Mapa De Cobertura Atual]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[_Pesquisa - Unaware Condition Runtime]]
- [[_Pesquisa - Prone Condition Runtime]]
