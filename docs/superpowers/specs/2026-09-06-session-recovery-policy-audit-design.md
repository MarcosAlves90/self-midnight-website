# Session Recovery Policy Audit Design

**Date:** 2026-09-06
**Status:** Approved for implementation
**Scope:** projeção pura do recoveryPolicy efetivo das entradas de Weaken

## Contexto

O journal de eventos agora preserva a sequência e o valor explícito de
WeakenedTrait.recoveryPolicy, mas o domínio ainda não oferece uma leitura
auditável e estável desse marcador. A aplicação precisa distinguir o efeito
observável de uma política manual sem expor todo o estado da sessão como
auditoria.

## Fonte normativa

O PDF em inglês fornecido pelo usuário, Mutants & Masterminds Deluxe Hero's
Handbook, Capítulo 6, página impressa 186, estabelece recuperação de pontos
perdidos por Weaken à razão de um por rodada e exclui Toughness enfraquecida
de objetos inanimados da recuperação automática. A página 187 deixa outros
traits de objetos sujeitos ao mestre e aos descritores. A projeção abaixo não
altera essa regra; apenas torna o marcador já decidido pelo domínio observável.

## Decisões

1. Criar projectSessionRecoveryPolicyAudit(state) como função pura.
2. Emitir uma entrada por WeakenedTrait, contendo apenas identidade do
   participante, identidade da entrada, traitId e política efetiva.
3. Normalizar ausência de recoveryPolicy para automatic, preservando a
   compatibilidade de sessões legadas e o comportamento atual do reducer.
4. Ordenar por participantId e weakenedTraitId, sem depender da ordem de
   inserção dos objetos.
5. Criar diffSessionRecoveryPolicyAudit(before, after) com mudanças
   created, updated e removed. Alterações em pontos, máximo, descritores
   ou origem não aparecem quando a política efetiva não muda.
6. Não incluir recordedAt, source, storage, I/O, inferência por kind ou
   mapeamento de traitId para Toughness.

## Compatibilidade e invariantes

- manual permanece manual em qualquer tipo de participante.
- Entradas legadas sem marcador aparecem como automatic.
- A projeção não muta SessionState nem suas entradas.
- O diff trata a troca de política no mesmo ID como updated.
- A auditoria é uma leitura derivada; applySessionEvent continua sendo a
  autoridade para mutações.

## Fora de escopo

- Adaptador de banco, filesystem ou rede.
- Histórico temporal baseado em SessionEventJournal.
- Alteração de recuperação, Cura, Reversible, Restorative ou UI.
- Retenção, paginação ou autorização de leitura.

## Links

- [[_Pesquisa - Session Event Journal]]
- [[_Pesquisa - Weaken Object Recovery Policy]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]
