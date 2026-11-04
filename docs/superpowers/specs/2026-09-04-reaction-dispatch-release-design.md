# Design: release de reaction dispatch claims

## Contexto

O ledger de reaction dispatch já impede que dois executores reservem o mesmo intent e exige um claim antes da conclusão. Um executor que falha depois de reservar pode, porém, deixar o dispatch em `claimed` indefinidamente.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define o disparo automático de Reaction sob circunstância específica, inclusive fora do turno. Expiração, release e retry são mecanismos da plataforma, não regras do livro.

## Decisão

- Adicionar o evento `release-reaction-dispatches`, com itens `{ dispatchId, claimId }`.
- Um dispatch `claimed` só volta a `pending` quando o `claimId` informado coincide com o claim ativo.
- O release remove o `claimId`; o dispatch pode ser reservado novamente por outro executor.
- Repetir o release depois que o dispatch já está `pending` é no-op. Isso cobre retry após confirmação perdida sem exigir estado adicional.
- Um token diferente não pode liberar claim alheio. Dispatch `completed` não pode ser reaberto.
- A decisão de que um claim expirou fica no adapter/orquestrador, que emite o evento; o reducer permanece determinístico e não consulta relógio, rede ou storage.
- O evento aceita vários releases em uma única transação lógica e não muta o estado quando nenhum item muda.

## Invariantes

- Claim sem `dispatchId` ou `claimId` não é válido.
- Dispatch ausente falha sem publicar estado parcial.
- `pending` não possui `claimId`; `claimed` possui claim; `completed` preserva o claim como histórico.
- Release não autentica usuário, não executa o poder e não altera resultado de rolagem.

## Critérios de aceite

1. Claim ativo com token correspondente retorna a `pending` sem `claimId`.
2. Retry do mesmo release é idempotente e preserva a mesma referência de estado.
3. Token concorrente falha e não altera o claim ativo.
4. Release de dispatch concluído falha.
5. Um dispatch liberado pode ser reservado novamente.
6. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- TTL automático, `Date.now()`, scheduler, persistência remota, fila, autenticação e execução do poder.
