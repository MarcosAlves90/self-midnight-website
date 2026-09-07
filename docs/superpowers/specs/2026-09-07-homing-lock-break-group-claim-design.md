# Design: escopo de grupo na observação de quebra Homing

## Contexto

O retry Homing multi-alvo agora possui `groupId` para separar ações que têm a
mesma assinatura estrutural. A observação persistida de lock break ainda
endereça apenas `kind`, `scheduleId` e `occurrenceId`, portanto não expressa o
grupo da ação que perdeu o lock.

## Fonte normativa

O PDF em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_, Cap. 6,
p. 193, define que concealment contra o sentido acurado pode quebrar o lock,
que Countering antes do acerto remove as chances restantes e que atingir outro
alvo faz o mesmo. Na p. 195, Multiattack mantém checagens independentes por
alvo.

O livro não define claims, IDs, `groupId` ou replay. Esses são contratos de
aplicação e precisam permanecer separados da regra.

## Decisão

Adicionar `groupId?: string` a `HomingLockBreakOccurrence`.

- Para schedules multi-alvo, uma observação com `groupId` só casa com o grupo
  exato do schedule.
- Uma observação sem `groupId` só casa com schedule sem grupo. Isso evita que um
  claim legado apague uma ação explicitamente agrupada por ambiguidade.
- `occurrenceId` mantém precedência como identidade durável por alvo; `groupId`
  é a identidade da ação multi-alvo.
- `groupId` em ocorrência `single` é rejeitado: a identidade de grupo desta
  fatia existe apenas para famílias multi-alvo.
- A unicidade do claim inclui `groupId`, para que ocorrências tecnicamente
  distintas não sejam colapsadas durante validação.
- Journals e eventos antigos sem o campo continuam válidos e determinísticos.

## Invariantes

1. Um claim com grupo A nunca remove schedule do grupo B.
2. Um claim sem grupo nunca remove schedule explicitamente agrupado.
3. O reducer não verifica sentidos, linha de visão, concealment, Countering ou
   troca de alvo; ele apenas aplica a observação já autorizada.
4. A informação nova atravessa JSON/journal por ser campo opcional do evento,
   sem versão obrigatória nova.

## Não escopo

- Autenticação Firebase, claims reais, roles ou UI de adjudicação.
- Inferência de fatos da mesa.
- Geração automática de `groupId` para produtores externos.
- Mudança de custo, ação, número de tentativas ou resolução de Homing.
