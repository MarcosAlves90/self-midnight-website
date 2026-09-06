# Session Recovery Policy Audit Record Design

**Date:** 2026-09-06
**Status:** Approved for implementation
**Scope:** envelope append-only da auditoria de recoveryPolicy

## Contexto

A projeção de recoveryPolicy já mostra o estado efetivo e o diff identifica
created, updated e removed. Falta uma fronteira de registro para que um
adapter forneça metadados operacionais e persista essas mudanças sem colocar
relógio, storage ou transporte no domínio.

## Fonte normativa

O PDF inglês de Mutants & Masterminds Deluxe Hero's Handbook, Capítulo 6,
páginas 186–187, continua sendo a autoridade para o comportamento de Weaken e
recuperação. O envelope desta fatia não interpreta essa regra; ele registra
uma projeção já calculada.

## Decisões

1. Adicionar metadata externa com eventId, revision, recordedAt e source.
2. Gerar um registro por mudança de identidade composta
   [participantId, weakenedTraitId].
3. Ordenar mudanças por participantId e weakenedTraitId.
4. Gerar recordId determinístico a partir de um namespace, eventId, revision e
   identidade da mudança.
5. Clonar snapshots e rejeitar IDs duplicados no mesmo lote.
6. Validar metadados e a forma da mudança; não usar relógio, I/O, reducer,
   inferência de tipo, upsert ou conflito de storage.

## Invariantes

- Registros do mesmo evento/revisão têm identidade lógica estável.
- Entrada, mudanças e snapshots não são mutados.
- created exige current; updated exige previous e current; removed exige
  previous.
- Um lote vazio retorna uma lista vazia.

## Fora de escopo

- Persistência concreta, deleção, retenção, locks, transações e UI.
- Consulta temporal e classificação de retry; serão fatias posteriores.
- Nova regra de M&M ou alteração do recoveryPolicy.

## Links

- [[_Pesquisa - Session Recovery Policy Audit]]
- [[_Pesquisa - Session Event Journal]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]
