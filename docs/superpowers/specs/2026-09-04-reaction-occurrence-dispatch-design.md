# Especificação: ledger idempotente de dispatch de Reaction

## Contexto

`findMatchingPowerReactions` já descobre candidatos elegíveis, mas uma nova
tentativa do mesmo comando ainda não possui uma marca de dispatch no estado do
encontro. Sem essa marca, adaptadores podem encaminhar a mesma ocorrência para
rolagem mais de uma vez durante retry ou replay.

Fonte normativa: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). O livro determina ativação automática quando a circunstância específica ocorre, inclusive fora do turno; ele não define uma política de retry, persistência ou prioridade técnica.

## Decisão

- Derivar um registro serializável por combinação `triggerId`, `actorId`,
  `powerId` e `effectId`.
- Usar um identificador determinístico e sem ambiguidade para que a mesma
  ocorrência produza a mesma chave em qualquer retry.
- Adicionar ao `EncounterState` um mapa opcional de dispatches, mantendo
  estados legados válidos.
- Adicionar um evento `record-reaction-dispatches` que aceite lote, grave
  somente registros novos e trate duplicatas idênticas como `changed: false`.
- Validar que a ocorrência já foi registrada, que o ator coincide com o
  participante reator e que uma chave existente não seja reutilizada com outro
  conteúdo.
- Manter a criação dos registros, a descoberta, a escolha de prioridade e a
  execução em operações separadas.

## Critérios de aceite

- Matches da mesma ocorrência geram IDs estáveis e preservam a ordem.
- Reaplicar o mesmo evento não modifica o estado e não cria outra entrada.
- Um dispatch para ocorrência ausente ou ator incorreto falha antes de mutar.
- Colisão de ID com conteúdo diferente falha de forma determinística.
- Estados sem o mapa opcional continuam aceitos e nenhuma entrada é mutada.

## Fora de escopo

Execução de poder, consumo de ação, prioridade entre Reactions, Selective,
deduplicação semântica de ocorrências distintas, janela, interrupção,
expiração, autorização, persistência remota, replay de efeitos, interpretação
de descrição textual e UI.
