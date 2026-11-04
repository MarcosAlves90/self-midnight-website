# Especificação: claim transacional de dispatch de Reaction

## Contexto

Seleção e autorização são consultas puras. Entre essa leitura e a execução,
dois consumidores ainda podem observar o mesmo intent `pending`. O ledger
precisa de uma reserva atômica para que somente o primeiro consumidor avance.

Fonte normativa: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196). A Reaction ativa automaticamente na circunstância específica e fora do turno; `claimId`, concorrência e recuperação de falhas são mecanismos da plataforma.

## Decisão

- Expandir o ciclo para `pending` → `claimed` → `completed`.
- Reservar em lote por `dispatchId`, `actorId` e `claimId`; o actor precisa
  coincidir com o dispatch e o primeiro claim vence.
- Repetir o mesmo claim é no-op para suportar retry; outro claim no mesmo
  dispatch falha sem sobrescrever a reserva existente.
- Exigir claim antes de completar; conclusão idempotente permanece válida.
- Manter `claimId` como token opaco fornecido pelo adapter, sem fingir que o
  domínio autentica o executor.
- Preservar registros legados sem status como `pending` e sem claim.

## Critérios de aceite

- Claim pendente marca o dispatch como `claimed` e impede nova seleção.
- Retry com o mesmo actor/token não muda o estado.
- Actor divergente ou claim concorrente diferente falha sem mutar.
- Dispatch pendente não pode ser concluído sem claim; claimed pode ser concluído
  uma vez.
- Registros concluídos e estados legados continuam coerentes.

## Fora de escopo

Autenticação do token, expiração/release de claim abandonado, execução de poder,
consumo de ação, prioridade, exclusividade de jogo, persistência remota,
replay, telemetria e UI.
