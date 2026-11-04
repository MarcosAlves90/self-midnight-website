# Design: execução autorizada de reaction dispatch

## Contexto

O ledger já descobre, seleciona, reserva e libera intents de Reaction. Os executores existentes (`executePowerAttack` e `executePowerSavingThrow`) ainda são chamados diretamente por adapters; falta uma fronteira única que impeça executar um dispatch com poder, ator ou trigger diferentes do intent reservado.

## Fonte normativa

- PDF primário em inglês: [Mutants & Masterminds Deluxe Hero's Handbook](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 195 (folha física 196).
- A fonte define Reaction como automática diante da circunstância configurada, inclusive fora do turno. O orquestrador abaixo implementa controle técnico de execução e não adiciona custo ou regra de jogo.

## Decisão

- Criar `executeReactionDispatch(encounter, request, rollD20?, session?)` no módulo de `power-uses`.
- A requisição inclui `dispatchId`, `actorId`, `claimId`, allowlist de autorização e um `PowerUseRequest` concreto.
- Antes de rolar, validar dispatch existente e `claimed`, token/ator, autorização, `power.id`, `effectId`, ação `reaction` e `reactionTrigger.id`.
- Delegar a execução para `executePowerUse`, preservando o motor de ataque/salvamento existente.
- Se o executor retornar, aplicar `complete-reaction-dispatches`; miss, resistência ou falha de defesa continuam sendo resultados normais da resolução e concluem o dispatch porque a reação foi executada.
- Se o executor lançar exceção, aplicar release com o mesmo token e retornar `{ status: "failed", error }`. O erro fica observável ao adapter e o dispatch volta a `pending`.
- A função não autentica tokens, não escolhe prioridade, não agenda TTL e não persiste o payload do resultado; essas responsabilidades permanecem nas camadas próprias.

## Invariantes

- Dispatch `pending` não pode ser executado sem claim.
- Claim diferente, ator divergente, autorização ausente e request cruzado falham antes da rolagem.
- Falha de execução não deixa claim abandonado.
- Estado é imutável; exceção não publica estado parcial.

## Critérios de aceite

1. Uma Reaction saving throw autorizada e corretamente vinculada é executada e concluída.
2. O executor recebe exatamente o request validado e o roller/session fornecidos.
3. Exceção do executor retorna falha observável e libera o claim.
4. Request com ator, poder, efeito ou trigger divergente falha antes de rolar.
5. Testes, typecheck, lint, build, Prettier e `git diff --check` passam.

## Fora de escopo

- Persistir/reproduzir o payload de `PowerUseResult` em retries posteriores.
- Autenticação real, TTL automático, prioridade, fila e UI.
