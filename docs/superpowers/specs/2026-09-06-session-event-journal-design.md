# Design — Journal versionado de eventos de sessão

## Contexto

O motor de sessão já reduz `SessionEvent` de forma imutável, mas o estado
atual não possui um contrato técnico para persistir e reconstruir a sequência
de eventos. A ausência desse envelope torna possível perder campos opcionais
como `WeakenedTrait.recoveryPolicy` ao salvar ou reidratar uma sessão.

O subsistema de auditoria de Reaction já demonstrou um padrão útil de
metadados externos, identidade estável e decisão explícita de conflito, mas
não deve ser acoplado ao reducer de sessão nem reutilizado como se os payloads
fossem iguais.

## Fonte normativa e limite

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
pp. 186–187, é a fonte primária para a semântica que o journal deve preservar:
`Weakened` recupera pontos por turno, enquanto `Toughness` enfraquecida de um
objeto precisa ser reparada e outros traits de objetos ficam a critério do
mestre. O livro não define JSON, replay, revisão, idempotência ou auditoria;
esses são contratos de infraestrutura da plataforma.

## Evidência no código

- `src/modules/session-state/domain/types.ts` define `SessionEvent` como união
  serializável e `SessionState` como projeção atual dos participantes.
- `applySessionEvent` já é o reducer único e rejeita payloads inválidos antes
  de produzir uma nova sessão.
- `WeakenedTrait.recoveryPolicy` é opcional por compatibilidade e precisa
  atravessar a serialização sem ser inferido do tipo do participante.
- Não existe journal/replay de `SessionEvent`; persistência de personagem é
  outro contexto e não deve receber estado de combate.

## Decisão

1. Criar `SessionEventRecord` com `eventId`, `revision`, `recordedAt`, `source`
   e `event`; metadados vêm do adapter/caller, nunca do reducer.
2. Criar `SessionEventJournal` versionado em `version: 1` com lista de records.
3. Validar IDs únicos e revisões únicas; replay ordena por revisão crescente e
   rejeita uma revisão duplicada, sem exigir que o journal conheça relógio ou
   transporte.
4. Oferecer JSON round-trip (`serialize`/`parse`) e replay pelo
   `applySessionEvent`, preservando o payload completo, inclusive
   `recoveryPolicy`.
5. Oferecer classificação pura de escrita: `append` quando não há record,
   `duplicate` para retry byte/semântico equivalente e `conflict` para o mesmo
   ID com conteúdo divergente. A função não grava, sobrescreve ou faz retry.
6. O journal não cria uma projeção de auditoria; a próxima fatia poderá
   comparar eventos/estados e expor mudanças de `recoveryPolicy` sobre este
   contrato.

## Invariantes

- Serializar e fazer parse mantém versão, ordem por revisão, metadados e
  payloads dos eventos.
- Replay do mesmo journal e estado inicial produz a mesma sessão sem mutar o
  estado inicial ou os records recebidos.
- Uma entrada `manual` continua `manual` após round-trip e replay.
- IDs e revisões duplicados falham antes de persistência/replay.
- Conflito de conteúdo é observável; não há upsert silencioso.
- O journal não altera ação, resistência, recuperação ou qualquer regra de
  poder.

## TDD

- RED: testar API ausente, round-trip de `recoveryPolicy`, ordenação, replay,
  imutabilidade, validações e classificação de retry/conflito.
- GREEN: implementar o menor envelope e exportar a API pelo barrel de sessão.
- Regressão: foco, suíte completa, typecheck, lint, Prettier, build e diff
  check.

## Fora de escopo

Storage remoto/local, transação, retenção, migração automática de versões,
projeção de auditoria, UI, logs, tracing, timestamps gerados pelo domínio e
qualquer regra nova do livro.
