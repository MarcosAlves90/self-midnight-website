# Weaken Aggregate Recovery Design

**Date:** 2026-09-06  
**Status:** Approved for implementation  
**Scope:** runtime de sessão para recuperação de `Weaken`

## Objetivo

Fazer a recuperação automática respeitar a projeção agregada de um traço:
quando várias entradas de `Weaken` afetam o mesmo participante e o mesmo traço,
um turno do alvo deve devolver um ponto total desse traço, em vez de devolver
um ponto por entrada de origem.

## Fonte normativa

O PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
Handbook_, Capítulo 6, página impressa 186, diz que os pontos perdidos por
`Weaken` retornam à razão de um por rodada no fim de cada turno do alvo. Na
página impressa 187, `Progressive` confirma que os ranks já perdidos continuam
recuperando à razão de um ponto por turno depois que a manutenção termina.

A fonte não descreve explicitamente como duas fontes independentes dividem a
recuperação. A decisão abaixo é uma interpretação conservadora do runtime: o
motor expõe uma projeção agregada por traço, portanto o relógio de recuperação
também não pode variar artificialmente conforme a quantidade de entradas do
ledger.

## Evidência do código atual

- `getWeakenedTraitPoints` em
  `src/modules/session-state/domain/session-state.ts` já soma todas as entradas
  cujo `traitId` normalizado representa o mesmo traço.
- `recoverWeakenedTraitList` fazia `points - 1` em cada entrada não progressiva
  no mesmo turno. Assim, duas fontes do mesmo traço faziam a projeção recuperar
  dois pontos.
- `getAbilityIdFromTraitId` e `normalizeDescriptor` já definem a mesma
  canonização usada pela projeção; a recuperação deve reutilizá-la.

## Decisão SDD

1. Em cada chamada de `advanceSessionTurnDurations`, reservar no máximo um
   ponto de recuperação por `(participante, traço normalizado)` cujo turno
   terminou.
2. Aplicar esse único ponto à primeira entrada elegível daquele traço, na
   ordem estável do ledger. Se ela tiver exatamente um ponto, remover a
   entrada; caso contrário, decrementar `points` em um.
3. Entradas `progressive` não são elegíveis enquanto a manutenção estiver
   ativa e não consomem o orçamento de recuperação. Uma fonte progressiva que
   já terminou continua seguindo a mesma regra normal.
4. Traços diferentes do mesmo participante recuperam independentemente, um
   ponto por traço no mesmo turno.
5. Preservar `id`, origem, descritores, flags e imutabilidade. Não alterar o
   comportamento de objetos, condições, `Absent Ability`, persistência, replay
   ou efeitos não-`Weaken` nesta fatia.

## Invariantes

- Turno de outro participante não recupera a entrada.
- Uma entrada progressiva ativa não é alterada.
- A soma retornada por `getWeakenedTraitPoints` cai no máximo um ponto por
  traço normalizado e por turno.
- O estado anterior e os objetos aninhados não são mutados.
- A entrada removida só desaparece quando o último ponto daquela entrada
  retorna.

## TDD planejado

- Regressão com duas fontes do mesmo traço: a soma cai de cinco para quatro,
  não para três.
- Regressão com aliases (`forca` e `FOR`): ambos dividem o mesmo orçamento.
- Regressão com dois traços diferentes: cada um recupera um ponto.
- Manutenção progressiva ativa não consome a recuperação do traço.
- Regressão existente de remoção da entrada e de imutabilidade permanece.

## Fora de escopo e incertezas

- O PDF deixa a recuperação de traits de objetos, exceto `Toughness`, a
  critério do mestre e não há inventário de traits de objeto no domínio. A
  política de `Toughness` será investigada em uma fatia separada.
- Não inferir um rank-base ou um novo efeito a partir de `maximum`; ele
  continua sendo apenas o limite da fonte que criou a entrada.

## Links

- [[_Pesquisa - Ability Rank Snapshot]]
- [[_Pesquisa - Weaken Debilitation Clamp]]
- [[_Pesquisa - Progressive Weaken]]
- [[_Pesquisa - Afeta Objetos em Weaken]]
- [[10 Backlog Priorizado - Plataforma M&M]]
