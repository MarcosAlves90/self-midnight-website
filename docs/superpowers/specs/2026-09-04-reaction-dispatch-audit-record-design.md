# Design: envelope append-only de auditoria de reaction dispatch

## Contexto

O diff entre snapshots já produz mudanças determinísticas, mas ainda falta um envelope que um adapter possa persistir em um armazenamento append-only. Esse envelope precisa carregar metadados de transporte sem contaminar o reducer com relógio, revisão, logger ou rede.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define a ativação automática da Reaction quando sua circunstância ocorre, inclusive fora do turno. Ela não define auditoria, append-only, evento técnico, revisão ou timestamp.
- O envelope é infraestrutura da plataforma e não altera a regra, ação, custo, alvo ou resolução do poder.

## Decisão

- Adicionar `createReactionDispatchAuditRecords(changes, metadata)` como função pura de fronteira do adapter.
- `metadata` exige `eventId`, `revision`, `recordedAt` e `source`; todos são fornecidos pelo adapter.
- `revision` é inteiro não negativo; tempos são números finitos; IDs e origem não podem ser vazios.
- Cada mudança vira um registro com `recordId` canônico derivado de `eventId`, `revision` e `dispatchId`.
- Ordenar mudanças por `dispatchId` e rejeitar duplicidade no mesmo lote para manter idempotência verificável.
- Copiar os snapshots `previous`/`current` para não manter referências de entrada.
- O resultado é um envelope para persistência; a função não grava, não envia, não usa relógio e não muta estados.

## Invariantes

- Repetir a mesma entrada produz os mesmos `recordId`s.
- O mesmo `eventId` + revisão + dispatch identifica o registro lógico; o adapter deve tratar conflitos de conteúdo na persistência.
- Mudanças continuam limitadas à projeção mínima e não expõem `PowerUseResult`.
- O envelope não afirma qual evento de jogo causou a mudança.

## Critérios de aceite

1. Metadata válida produz registros completos e ordenados.
2. `recordId` é estável e derivado sem aleatoriedade ou relógio implícito.
3. Snapshots são copiados e a entrada não é mutada.
4. Lote vazio retorna `[]`.
5. IDs duplicados e metadata inválida falham explicitamente.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Escrita em Firestore/local storage, logger, tracing, métricas, retries de transporte e retenção.
- Escolha de timestamp/revisão/event ID.
- Reconstrução histórica ou inferência causal a partir dos snapshots.
