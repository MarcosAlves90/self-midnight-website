# Design: identidade temporal de ocorrências Homing

## Contexto

Os schedules Homing já aceitam `occurrenceId`, mas os constructors usam o
`scheduleId` lógico como fallback. Assim, a mesma ação (poder, efeito, ator e
alvo) criada em turnos diferentes pode colidir no ledger, apesar de cada
retry pertencer a uma ocorrência temporal distinta.

## Fonte normativa

O PDF inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, define que uma falha de Homing gera nova tentativa no início do
próximo turno, como ação livre, com somente uma checagem por rodada. O PDF
define o timing da tentativa; não define IDs ou persistência. A identidade
temporal é uma decisão de arquitetura para transportar essa regra sem perder
ocorrências.

## Decisão

- Criar um helper compartilhado para derivar o fallback determinístico
  `scheduleId@dueTurnKey`.
- Aplicar o helper aos constructors de Homing unitário e multi-alvo de Dano,
  Aflição e Weaken.
- Preservar `occurrenceId` explícito sem transformação.
- Manter validators e consumers compatíveis com schedules legados sem
  `occurrenceId`; nesses payloads o fallback histórico continua sendo `id`.
- O retry usa a identidade já persistida, portanto não cria outra ocorrência
  ao mudar `nextTurnKey`.

## Fora do escopo

- Não gerar IDs aleatórios ou ler relógio dentro do domínio.
- Não resolver duas ações indistinguíveis no mesmo turno; para isso o caller
  ainda precisa fornecer `occurrenceId`/`groupId` explícito.
- Não alterar regras de Homing, lock break, autorização, transporte remoto,
  UI ou o schema de eventos.

## Invariantes

1. Constructors sem ID explícito geram a mesma ocorrência para o mesmo
   `scheduleId` e `dueTurnKey`.
2. A mesma ação lógica em turnos diferentes recebe ocorrências diferentes.
3. Requeue/replacement do mesmo turno preserva a identidade temporal.
4. IDs explícitos permanecem byte a byte iguais.
5. Estado e journal continuam aceitando registros antigos sem `occurrenceId`.
