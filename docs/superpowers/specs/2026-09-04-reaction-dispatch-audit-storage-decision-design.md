# Design: decisão de persistência da auditoria de reaction dispatch

## Contexto

O envelope append-only já possui `recordId` lógico estável, mas o adapter ainda precisa decidir o que fazer ao reenviar um registro. Sem uma decisão explícita, um retry pode duplicar dados ou um conflito pode ser mascarado por um upsert.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define a ativação automática da Reaction quando sua circunstância ocorre, inclusive fora do turno. Ela não define storage, idempotência de persistência, conflito ou retry de infraestrutura.
- A decisão abaixo é operacional da plataforma e não altera as regras do jogo.

## Decisão

- Adicionar `classifyReactionDispatchAuditWrite(existing, incoming)` como consulta pura.
- Sem registro existente, retornar `append`.
- Com mesmo `recordId` e conteúdo canônico equivalente, retornar `duplicate`; o adapter pode tratar como retry confirmado sem novo append.
- Com mesmo `recordId` e conteúdo diferente, retornar `conflict`; nenhum overwrite é autorizado pelo classificador.
- Rejeitar comparação de registros com IDs diferentes, pois indica lookup incorreto no adapter.
- Comparar metadata e snapshots em uma representação de campos fixa, sem depender da ordem incidental das propriedades.
- Não escrever, travar, emitir evento, resolver conflito ou chamar rede.

## Invariantes

- A função não muta os registros.
- O mesmo par de entradas sempre produz a mesma decisão.
- `duplicate` não significa que a persistência ocorreu; apenas que o retry é equivalente ao registro já encontrado.
- `conflict` exige intervenção/política externa e nunca é convertido em upsert implícito.

## Critérios de aceite

1. Registro ausente gera `append`.
2. Retry equivalente gera `duplicate` mesmo com objetos independentes.
3. Mesmo ID com metadata ou snapshot diferente gera `conflict`.
4. IDs diferentes falham explicitamente.
5. Entradas permanecem imutáveis.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Storage concreto, transação, lock, retry/backoff, resolução manual, retenção e transporte.
- Alterar ou sobrescrever registros existentes.
- Reinterpretar auditoria técnica como regra de Reaction do livro.
