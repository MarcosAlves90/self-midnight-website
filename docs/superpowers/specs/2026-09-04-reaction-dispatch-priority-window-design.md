# Design: prioridade e janela de seleção de reaction dispatch

## Contexto

O ledger já garante claim e execução idempotentes, mas a seleção por `dispatchId` não oferece uma consulta determinística para um worker que precisa escolher o próximo intent entre várias Reactions pendentes.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define que Reaction ocorre automaticamente quando sua circunstância específica acontece, inclusive fora do turno. Ela não define prioridade técnica de fila nem TTL de claim.

## Decisão

- Adicionar `priority?: number` ao dispatch. O campo é metadado técnico, inteiro finito, e o default legado é `0`.
- Adicionar a consulta pura `selectNextReactionDispatchForExecution(state, authorization, window)`.
- A janela exige `triggerIds` explícitos; somente dispatches pendentes cujo `triggerId` esteja na janela são candidatos.
- Ordenar candidatos por prioridade decrescente e, em empate, por `dispatchId` crescente. A prioridade não altera custo, ação, alvo ou regra da Reaction.
- Filtrar autorização antes de retornar o primeiro candidato; nenhum claim é criado pela consulta.
- Janela vazia ou sem candidato autorizado retorna `undefined`, sem erro e sem mutação.
- Registros legados sem prioridade seguem com prioridade `0`; retry de um dispatch já registrado com prioridade conflitante falha para não esconder metadado divergente.
- Janela temporal real, expiração e decisão de TTL permanecem responsabilidade do adapter; `triggerIds` representam apenas a fronteira explícita do evento permitido.

## Invariantes

- Prioridade inválida não entra no ledger.
- Seleção nunca executa, autentica token, faz claim ou consome orçamento.
- O mesmo estado e a mesma janela sempre produzem o mesmo candidato.
- Dispatch fora da janela não pode ser selecionado mesmo que esteja autorizado.

## Critérios de aceite

1. Candidato de maior prioridade é escolhido.
2. Empates são resolvidos por ID canônico.
3. Janela filtra trigger diferente e autorização filtra ator não autorizado.
4. Consulta não muta o estado e retorna `undefined` sem candidato.
5. Prioridade conflitante em retry é rejeitada; legado sem prioridade continua válido.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Prioridade normativa do livro, relógio, TTL, scheduler, fila remota e UI.
