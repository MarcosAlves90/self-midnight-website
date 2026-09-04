# Especificação: descoberta de Reactions por ocorrência

## Contexto

O encontro já registra ocorrências estruturadas (`kind`, participante e
correlação), e o runtime já compara um gatilho manual com o poder. Ainda faltava
uma operação pura para descobrir quais poderes do participante afetado estão
aptos a reagir a uma ocorrência, sem obrigar o chamador a repetir filtros ou
inventar prioridades.

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). A Reaction ativa automaticamente quando sua circunstância específica ocorre, inclusive fora do turno do personagem.

## Decisão

- Introduzir `findMatchingPowerReactions(trigger, candidates)` como operação
  pura e idempotente.
- Considerar candidato somente quando seu `actorId` for o participante da
  ocorrência, a ação efetiva for `reacao` e o `kind` coincidir exatamente.
- Ignorar candidatos não reativos, de outro participante ou com gatilho
  ausente, pois a validação da ficha já os diagnostica.
- Preservar a ordem de entrada; não inferir prioridade, exclusividade,
  interrupção ou limite de uma Reaction por ocorrência.
- Retornar o perfil projetado junto ao candidato para evitar que o dispatch
  repita a derivação da ação.
- Não mutar a ocorrência, candidatos, poderes ou estado do encontro.

## Critérios de aceite

- Ocorrência `attacked` encontra todas as Reactions `attacked` do participante
  atingido.
- Reactions de outro participante ou com outro `kind` ficam fora.
- Efeito padrão/livre + extra Reaction é reconhecido como ação efetiva `reacao`.
- Candidato sem trigger configurado não é elegível.
- Ordem e imutabilidade são preservadas.

## Fora de escopo

Execução do poder, consumo de ação, prioridade, Selective, múltiplas
ocorrências, deduplicação, autorização, janela, interrupção, expiração,
persistência, replay, UI e interpretação da descrição textual.
