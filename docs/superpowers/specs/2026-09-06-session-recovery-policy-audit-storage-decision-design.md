# Session Recovery Policy Audit Storage Decision Design

**Date:** 2026-09-06
**Status:** Approved for implementation
**Scope:** decisão pura de escrita para registros de recoveryPolicy

## Contexto

O adapter já pode criar, consultar e planejar retenção de registros. Falta
classificar uma tentativa de escrita como nova, retry equivalente ou conflito,
sem esconder divergências atrás de upsert.

## Decisões

1. Expor classifySessionRecoveryPolicyAuditRecordWrite.
2. Retornar append quando não há registro existente.
3. Exigir o mesmo recordId na comparação; IDs diferentes falham explicitamente.
4. Retornar duplicate apenas quando todos os dados do registro forem iguais.
5. Retornar conflict quando o mesmo recordId carrega metadata ou snapshot
   diferente.
6. Validar ambos os registros com o contrato da fábrica/histórico antes de
   comparar e não fazer I/O, lock, transação ou escrita.

## Fonte e limites

O PDF inglês de Mutants & Masterminds, Capítulo 6, páginas 186–187, define
Weaken e recuperação, não idempotência de storage. Esta é uma política de
infraestrutura e não altera o motor de regras.

## Fora de escopo

- Resolver conflito, escolher vencedor ou executar upsert.
- Persistência concreta, lock, transação, autorização e UI.

## Links

- [[_Pesquisa - Session Recovery Policy Audit History]]
- [[_Pesquisa - Session Recovery Policy Audit Record]]
- [[_Pesquisa - Session Event Journal]]
- [[10 Backlog Priorizado - Plataforma M&M]]
