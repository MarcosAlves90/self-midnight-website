# Session Recovery Policy Audit History Design

**Date:** 2026-09-06
**Status:** Approved for implementation
**Scope:** consulta pura e candidatos de retenção para registros de recoveryPolicy

## Contexto

O domínio já cria registros append-only, mas um adapter precisa consultar um
recorte determinístico e planejar quais IDs atingiram a idade de retenção sem
delegar relógio, deleção ou storage ao reducer.

## Decisões

1. Consultar por participantId, weakenedTraitId, eventId, intervalo inclusivo
   de recordedAt e limit opcional.
2. Ordenar por recordedAt, revision e recordId, todos crescentes.
3. Retornar cópias independentes dos registros e aceitar histórico vazio.
4. Planejar retenção com now e maxAgeMs fornecidos externamente; idade igual ao
   limite é elegível e timestamps futuros não são candidatos.
5. Retornar apenas IDs candidatos; não apagar, arquivar, persistir ou chamar
   rede.
6. Validar IDs únicos, intervalo, limite e números finitos antes de consultar.

## Fonte e limites

O PDF inglês de Mutants & Masterminds, Capítulo 6, páginas 186–187, define a
regra de recuperação de Weaken, não histórico, paginação, TTL ou retenção.
Essas decisões são infraestrutura da plataforma e não alteram a regra.

## Fora de escopo

- Storage, deleção, arquivamento, lock, transação, logger e UI.
- Paginação remota, autorização e conflito de escrita.
- Nova interpretação de recoveryPolicy ou de Toughness de objeto.

## Links

- [[_Pesquisa - Session Recovery Policy Audit Record]]
- [[_Pesquisa - Session Recovery Policy Audit]]
- [[_Pesquisa - Session Event Journal]]
- [[10 Backlog Priorizado - Plataforma M&M]]
