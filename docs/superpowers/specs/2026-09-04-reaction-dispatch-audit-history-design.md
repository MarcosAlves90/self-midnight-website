# Design: consulta e candidatos de retenção da auditoria de reaction dispatch

## Contexto

O adapter já consegue formar registros append-only e classificar retries/conflitos, mas ainda precisa consultar o histórico e identificar registros antigos sem fazer I/O ou apagar dados dentro do domínio.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define a ativação automática da Reaction quando sua circunstância ocorre, inclusive fora do turno. Ela não define histórico, consulta, retenção, expiração de auditoria ou armazenamento.
- Consulta e retenção são decisões operacionais da plataforma e não alteram as regras do jogo.

## Decisão

- Adicionar `queryReactionDispatchAuditRecords(records, query?)` como leitura pura.
- Permitir filtros opcionais por `dispatchId`, `eventId`, intervalo inclusivo de `recordedAt` e `limit`.
- Ordenar resultados por `recordedAt`, depois `revision`, depois `recordId`, todos em ordem crescente.
- Retornar cópias independentes dos registros; `limit: 0` retorna lista vazia.
- Adicionar `planReactionDispatchAuditRetention(records, policy)` que apenas lista IDs cuja idade atingiu `maxAgeMs`.
- A política recebe `now` e `maxAgeMs` externamente; timestamps futuros não entram e idade igual ao limite é elegível.
- Validar IDs únicos, intervalos e números finitos; não excluir, arquivar, reter, gravar ou transportar nenhum registro.

## Invariantes

- Nenhuma função muta a coleção de entrada ou seus snapshots.
- A consulta é determinística e não depende da ordem de chegada do storage.
- O planejador de retenção devolve candidatos, não executa deleção.
- `duplicate`/`conflict` e retenção continuam políticas do adapter; o domínio não faz upsert nem escolhe retenção implícita.

## Critérios de aceite

1. Consulta filtra por dispatch/evento, intervalo e limite, em ordem determinística.
2. Consulta retorna cópias e aceita histórico vazio.
3. Retenção lista apenas registros antigos, ordenados e sem incluir futuros.
4. Idade no limite é elegível; `maxAgeMs` negativo e tempos inválidos falham.
5. IDs duplicados e filtros inválidos falham explicitamente.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Storage, deleção, arquivamento, retenção automática, locks, transações, logger, métricas e UI.
- Paginação remota, autorização e resolução de conflitos.
- Qualquer nova interpretação da regra de Reaction.
