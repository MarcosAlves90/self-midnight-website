# Especificação: seleção autorizada de dispatch de Reaction

## Contexto

O ledger já diferencia intents pendentes de concluídos, mas a camada que chama
o executor ainda precisa declarar qual ator está autorizado a ser executado.
Sem esse contrato, um adapter poderia selecionar um intent válido e encaminhá-
lo usando uma identidade implícita ou cruzada.

Fonte normativa: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). A Reaction ocorre automaticamente diante da circunstância específica, inclusive fora do turno; a allowlist abaixo é uma proteção técnica da plataforma, não uma regra adicional do livro.

## Decisão

- Criar `selectReactionDispatchForExecution(state, dispatchId,
authorization)` como consulta pura.
- Exigir `authorizedActorIds` explícito e selecionar somente quando o ator do
  dispatch estiver nessa allowlist.
- Exigir ID específico; não escolher implicitamente entre múltiplas Reactions
  e não inferir prioridade.
- Rejeitar dispatch inexistente, já concluído ou ator não autorizado antes de
  devolver o registro.
- Devolver uma cópia normalizada como `pending`, sem alterar o estado; claim
  concorrente, execução, conclusão e expiração permanecem contratos separados.

## Critérios de aceite

- Intent pendente com ator autorizado é selecionado por ID.
- Ator não autorizado, ID desconhecido e intent concluído falham com erros
  estáveis.
- A consulta não muta o estado nem converte autorização em execução.
- A seleção não ordena, deduplica ou escolhe prioridade entre intents.

## Fora de escopo

Autenticação de usuário, autorização remota, claim/reserva concorrente,
execução de poder, consumo de ação, prioridade, exclusividade, janela,
interrupção, expiração, persistência remota, replay e UI.
