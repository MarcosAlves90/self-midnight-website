# Design: diff append-only da auditoria de reaction dispatch

## Contexto

`projectReactionDispatchAudit` já fornece uma read model estável do estado atual. Um adapter que queira manter auditoria append-only ainda precisa descobrir quais entradas mudaram entre o snapshot anterior e o seguinte, sem colocar logger, timestamp ou transporte dentro do domínio.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define que Reaction é ativada automaticamente quando sua circunstância específica ocorre, inclusive fora do turno. Ela não define auditoria append-only, revisões, timestamps ou telemetria.
- O diff é infraestrutura da plataforma e não altera qualquer regra de jogo.

## Decisão

- Adicionar `diffReactionDispatchAudit(before, after)` como função pura entre dois `EncounterState`s.
- Projetar ambos os estados pela read model existente antes de comparar.
- Emitir mudanças classificadas como `created`, `updated` ou `removed`.
- Ordenar mudanças pelo `dispatchId` lexical e comparar todos os campos da entrada projetada.
- Retornar snapshots projetados, nunca referências dos estados de entrada.
- Não inferir qual evento causou a mudança, nem adicionar relógio, número de revisão, logger ou transporte; o adapter anexa esses metadados ao persistir.
- Estado idêntico retorna lista vazia.

## Invariantes

- Nenhuma mutação dos estados de entrada ou das suas coleções.
- A mesma dupla de estados produz a mesma lista e ordem.
- A projeção continua limitada ao envelope mínimo e não expõe `PowerUseResult`.
- O diff não autoriza, reivindica, libera, executa ou repete dispatches.

## Critérios de aceite

1. Novo dispatch produz `created` com snapshot atual.
2. Alteração de claim/status/outcome produz `updated` com snapshots anterior e atual.
3. Ausência no estado seguinte produz `removed` sem inventar uma remoção do reducer.
4. Estados equivalentes produzem `[]`.
5. Mudanças são ordenadas por ID e não mutam entradas.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Persistência append-only, timestamps, revisões, retenção, logger, tracing, métricas e transporte.
- Inferência de causa a partir de diferenças de snapshots.
- Alteração do reducer ou do contrato normativo de Reaction.
