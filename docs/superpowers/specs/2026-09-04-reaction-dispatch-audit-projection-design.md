# Design: projeção de auditoria de reaction dispatch

## Contexto

O ledger já mantém o estado atual de dispatches, claims e o envelope mínimo do resultado. Adapters e UI ainda precisam conhecer a situação de vários intents sem acessar o formato interno do reducer ou serializar o resultado completo do poder.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define que Reaction é ativada automaticamente quando sua circunstância específica ocorre, inclusive fora do turno. Ela não define log, auditoria, telemetria ou formato de fila.
- A projeção abaixo é uma decisão técnica de observabilidade e não altera a regra, o custo, a ação ou a resolução da Reaction.

## Decisão

- Adicionar `projectReactionDispatchAudit(state)` como consulta pura do estado atual.
- Emitir uma entrada por dispatch, ordenada por `dispatchId` lexical, independentemente da ordem de inserção.
- Normalizar status ausente para `pending` e prioridade ausente para `0`, preservando compatibilidade com registros legados.
- Expor apenas identidade, origem, actor, poder, efeito, prioridade, claim ativo e resumo mínimo de execução.
- Representar sucesso com `executionId`, `outcome`, `kind` e `resolutionOutcome`; representar falha com `executionId`, `outcome` e `message`.
- Omitir payload do `PowerUseResult`, dados de rolagem e qualquer campo que o ledger não persista.
- Não acessar logger, relógio, rede ou histórico externo; o adapter decide como transportar ou armazenar a projeção.

## Invariantes

- A consulta não muta `EncounterState` nem os objetos de execução.
- O resultado é determinístico para o mesmo estado.
- Nenhuma entrada de auditoria concede autorização, claim, release, execução ou replay.
- A projeção descreve estado atual, não promete histórico completo de transições.

## Critérios de aceite

1. Dispatches pendentes, claimed e completed são projetados com status normalizado.
2. Prioridade legada ausente aparece como `0`.
3. Execução de sucesso e falha expõe somente o envelope mínimo correspondente.
4. A ordem é determinística e a entrada não é mutada.
5. Estado sem dispatch retorna lista vazia.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Histórico append-only, métricas, tracing, logger, armazenamento remoto e UI.
- Autorização ou filtragem por usuário.
- Serialização do payload completo do motor de poderes.
