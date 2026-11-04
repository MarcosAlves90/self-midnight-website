# Especificação: participante do gatilho de reação

## Problema

O evento reativo já carrega `id` e `kind`, mas não identifica para qual
participante a circunstância ocorreu. Assim, uma chamada pode executar uma
reação para outro participante sem que o preflight tenha como rejeitar essa
associação.

## Evidência normativa primária

- PDF em inglês fornecido pelo usuário, Cap. 6, p. 195: Reaction ocorre
  automaticamente quando um evento específico acontece e os exemplos incluem
  alguém atacar ou tocar o usuário.
- O PDF é a autoridade da regra; `participantId` representa apenas o usuário
  da reação no contrato de execução e não substitui a decisão do mestre sobre
  a adequação da circunstância.

## Contrato

- `EncounterReactionTrigger` passa a exigir `id`, `kind` e
  `participantId`, todos strings não vazias e propriedades próprias.
- Uma ação `reaction` só é permitida quando
  `reactionTrigger.participantId` é igual ao participante que executa a ação.
- A rejeição ocorre no preflight, antes do roller e antes de qualquer evento ou
  mutação observável.
- O evento `spend-action` preserva o trigger completo; reação continua sem
  consumir standard/move/free.
- Ataques, salvamentos e poderes continuam usando a mesma representação e o
  mesmo preflight, sem regra duplicada nos wrappers.

## Compatibilidade e limites

- O contrato interno de trigger evolui de forma explícita; fixtures e
  consumidores existentes desta branch são migrados nesta fatia.
- Não há hidratação de histórico legado nesta camada; migração/persistência do
  evento fica para o intercâmbio e o armazenamento de sessão.
- `kind` permanece aberto; não há catálogo, detecção de ocorrência, origem ou
  alvo do evento, prioridade, interrupção, janela temporal, autorização ou UI.

## Critério de aceite

Uma reação com `participantId` correspondente executa fora do turno e mantém o
orçamento intacto. Um trigger ausente, inválido ou pertencente a outro
participante falha antes do d20, e os caminhos de ataque/salvamento e seus
wrappers de poder preservam o mesmo comportamento.
