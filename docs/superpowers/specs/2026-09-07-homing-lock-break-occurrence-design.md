# Design: identidade durável para quebra de lock de Homing

**Data:** 2026-09-07  
**Fatia:** lock break sem replay indevido por ocorrência  
**Status:** aprovado para implementação

## Problema

O evento `break-homing-locks` já registra `concealment`, `countered` e
`different-target`, mas sua ocorrência é endereçada apenas por `scheduleId`.
Os schedules aceitam `occurrenceId` somente como um campo opcional que precisa
ser igual ao próprio ID lógico. Assim, duas ocorrências do mesmo ataque,
ator, efeito e alvo não podem ser separadas com segurança no replay.

O PDF inglês, Cap. 6, p. 193, encerra as chances do lock afetado quando há
ocultação, Countering antes do acerto ou acerto em alvo diferente. A remoção
precisa atingir esse lock específico, sem cancelar outra ocorrência válida e
sem consumir o budget de Homing novamente.

## Decisão

- `id` continua sendo a identidade lógica usada por compatibilidade e pela
  família do schedule.
- `occurrenceId` pode ser distinto e representa a ocorrência durável. Dados
  legados sem ele continuam usando `id` como fallback.
- `HomingLockBreakOccurrence` aceita `occurrenceId` opcional. Quando presente,
  a remoção exige `scheduleId` e `occurrenceId` exatos; quando ausente, o
  comando legado só alcança schedules legados ou ocorrências cujo fallback é o
  próprio `scheduleId`.
- Os quatro schedules Homing aceitam e validam ocorrência distinta. O
  `advanceEncounterTurn` carrega `id` e `occurrenceId` de cada alvo para o
  retry, mantendo a mesma ocorrência ao mudar apenas o `nextTurnKey`.
- A autorização continua no adapter (`applyAuthorizedHomingLockBreak`); o
  reducer permanece uma primitive determinística de replay.

## Invariantes

- Uma quebra com ocorrência exata remove somente aquela entrada e deixa outra
  ocorrência com o mesmo `scheduleId` pendente.
- Uma quebra já aplicada é idempotente.
- Concealment, Countered e alvo diferente não geram rolagem nem consomem
  `attemptsRemaining` no avanço posterior.
- O caminho legado de `scheduleId` continua funcionando para schedules antigos
  e para os schedules criados sem ocorrência explícita.
- Nenhuma camada infere sentidos, ocultação, geometria, Countering ou alvo.

## Fora do escopo

- Autenticação real, claims Firebase, papéis de usuário ou UI.
- Seleção automática de outro alvo.
- Alterar a regra de Homing, Multiattack ou o budget compartilhado.
- Migrar journals antigos ou tornar `occurrenceId` obrigatório.

## Critérios de aceite

1. RED reproduz que a implementação atual rejeita duas ocorrências com o
   mesmo `scheduleId` quando deveriam coexistir e não consegue quebrar só uma.
2. GREEN valida ocorrência distinta, quebra exata e compatibilidade legada.
3. Um retry persistido conserva `occurrenceId` ao ser reenfileirado.
4. Journal/replay e avanço de turno não executam a ocorrência removida.
5. Regressão, typecheck, lint, Prettier, build e `git diff --check` passam.
