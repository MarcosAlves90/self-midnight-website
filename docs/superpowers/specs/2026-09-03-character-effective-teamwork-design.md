# Líder efetivo de equipe a partir de ficha — Design

## Objetivo

Propagar para o adaptador contextual o resultado do líder com o auxílio
aplicado, mantendo a identidade da ficha e o resultado bruto.

## Escopo

- manter `leader` como resultado sem auxílio;
- adicionar `effectiveLeader` com `actorId`, `skillId` e resultado efetivo;
- reutilizar o resultado já calculado pelo núcleo genérico;
- não consumir nova rolagem nem recompor bônus no adaptador.

## Fora de escopo

- escolher líder ou ajudantes;
- aplicar o resultado a `EncounterState` ou persistir evento;
- decidir limites narrativos ou consequências.

## Invariantes

- `leader` e `effectiveLeader` conservam o mesmo `actorId` e `skillId`;
- ambos usam o mesmo d20;
- o bônus efetivo é o `totalHelperBonus` do núcleo;
- o adaptador não duplica a fórmula de bônus nem muta a request.
