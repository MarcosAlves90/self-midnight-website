# Especificação — Runtime de `Unaware`

## Objetivo

Fazer a consulta de awareness reconhecer `Unaware` como estado explícito da
sessão, sem duplicar a semântica já projetada para `Asleep` e `Incapacitated`.

## Fonte normativa

O _Mutants & Masterminds Deluxe Hero’s Handbook_, capítulo 1, seção de
condições (pp. 17–18), define `Unaware` como a incapacidade de perceber o
entorno, fazer testes de interação ou Perception e realizar ações baseadas
nesses sentidos. Quando limitado a sentidos específicos, o nome da condição
explicita o sentido e os sujeitos têm concealment total nesses sentidos.

## Evidência no código atual

- `SessionAwareness` já possui o resultado binário `aware | unaware`.
- `getSessionAwareness` só considera `Asleep` e `Incapacitated`.
- `ConditionInstance` persiste `conditionId`, mas não havia predicado
  compartilhado para `Unaware`.
- O motor ainda não possui contrato de sentidos, Perception, interação ou
  concealment; esses efeitos não devem ser inventados nesta fatia.

## Decisão

1. Adicionar `UNAWARE_CONDITION_IDS` com o ID fonte-compatível `unaware` e
   expor `isUnawareCondition`.
2. Fazer `getSessionAwareness` retornar `unaware` quando o participante tiver
   `unaware`, mantendo `Asleep` e `Incapacitated` como causas já existentes.
3. Não adicionar aliases localizados ou nomes como `visually unaware` sem um
   contrato confirmado de serialização.
4. Não alterar checks, ações, Perception, concealment ou recuperação; a query
   continua pura e apenas deriva o estado binário.

## Invariantes

- Participante ausente ou sem condições continua `aware`.
- Qualquer condição reconhecida de awareness prevalece sobre condições neutras.
- A consulta não muta `SessionState`, não cria eventos e não remove condições.
- `Blind`, `Deaf` e `visually unaware` permanecem sem efeitos implícitos.

## Critérios de aceitação

- `isUnawareCondition("unaware")` retorna `true` e valores não relacionados
  retornam `false`.
- `getSessionAwareness` projeta `unaware` para a condição explícita.
- O barrel público expõe o catálogo e o predicado.
- As projeções existentes de `Asleep`/`Incapacitated` e o estado `aware` são
  preservados.
- Testes focados, suíte completa, typecheck, lint, build, Prettier direcionado
  e `git diff --check` passam.

## Fora de escopo / próximos gaps

- Restringir a condição a uma ou mais sentidos.
- Penalidade de Perception, interação e ações baseadas em sentidos.
- Concealment, linha de visão, Blind e Deaf.
- Despertar/recuperação automática fora dos fluxos já existentes.

## Referências

- [[00 Índice - Gaps M&M]]
- [[02 Mapa De Cobertura Atual]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[_Pesquisa - Prone Condition Runtime]]
- [[_Pesquisa - Affliction Sleep Runtime]]
