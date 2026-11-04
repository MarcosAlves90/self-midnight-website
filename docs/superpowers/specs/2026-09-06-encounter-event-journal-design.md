# Design: journal determinístico de eventos de encontro

**Data:** 2026-09-06  
**Status:** aprovado pelo pedido contínuo de desenvolvimento  
**Escopo:** domínio `encounter-state`

## Problema

`EncounterState` já conserva agendas de efeitos secundários, Affliction
Progressiva, Weaken Progressivo e Weaken Progressivo simultâneo. Porém, o
projeto só possui replay/serialização para eventos de `SessionState`. Uma
reabertura ou sincronização de encontro não consegue reconstruir
deterministicamente essas agendas a partir dos eventos do próprio encontro.

## Evidência e autoridade

- O código atual expõe `EncounterEvent` e `applyEncounterEvent`, incluindo
  eventos de `enqueue`, `consume` e `replace` para as agendas.
- O journal de sessão já estabelece o contrato local de registros versionados,
  ordenação por revisão, serialização estável e classificação de retry.
- O PDF inglês de Mutantes & Malfeitores é a fonte primária das regras, mas não
  prescreve persistência. Cap. 6, pp. 186, 195 e 196 sustentam a semântica de
  Progressive, Multiattack e Split já implementada; este slice não altera essa
  semântica.

## Decisão

Criar `EncounterEventJournal` no domínio de encontro com:

1. registros imutáveis (`eventId`, `revision`, `recordedAt`, `source`, `event`);
2. versão explícita `1` e validação de envelope;
3. ordenação determinística por `revision` e `eventId`;
4. serialização JSON e parsing defensivo;
5. replay sobre um `initialState` fornecido pelo chamador;
6. classificação explícita de `append`, `duplicate` e `conflict`.

O `initialState` é obrigatório no replay porque o id do encontro pertence ao
domínio e não deve ser sintetizado por uma API de persistência. O journal não
é storage remoto, não autoriza eventos e não cria regras novas.

## Invariantes

- Não há dois registros com o mesmo `eventId` ou `revision`.
- A entrada do journal e os eventos são clonados para evitar mutação externa.
- A serialização da mesma sequência lógica produz o mesmo JSON.
- Replay aplica os eventos na ordem de revisão, mesmo que o transporte os
  entregue fora de ordem.
- Retry equivalente é `duplicate`; mesmo id com conteúdo diferente é
  `conflict`.
- Falhas de contrato são explícitas e não são convertidas em estado parcial.

## Fora de escopo

- armazenamento Firebase, autorização, sincronização entre clientes e
  migrações de versão;
- snapshot adicional de `EncounterState`;
- alteração das regras de resolução, recuperação ou iniciativa;
- refatoração do journal de sessão.

## Critérios de aceite

- testes cobrem replay de uma agenda progressiva, round-trip JSON, ordenação,
  imutabilidade, duplicidade e conflito;
- typecheck, lint, testes, build, Prettier e `git diff --check` passam;
- documentação Obsidian aponta para o design, o commit e a branch de release;
- `origin/main` permanece inalterada.
