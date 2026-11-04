# Weaken Object Recovery Policy Design

**Date:** 2026-09-06  
**Status:** Approved for implementation  
**Scope:** política explícita de recuperação automática no ledger de `Weaken`

## Objetivo

Permitir que uma entrada de `Weaken` marque a recuperação como manual quando a
regra ou a mesa exigir reparo/recuperação externa. O primeiro caso normativo é
`Toughness` enfraquecida em objeto, que não retorna automaticamente.

## Fonte normativa

O PDF em inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
Handbook_, Capítulo 6, página impressa 186, estabelece que pontos perdidos por
`Weaken` retornam a uma razão de um por rodada no fim do turno do alvo, mas
exclui a `Toughness` de objetos inanimados: ela precisa ser reparada. Na página
187, a regra de `Affects Objects` deixa a recuperação de outros traits de
objetos a critério do mestre e dos descritores do efeito.

## Evidência no código atual

- `ParticipantSessionState.kind` já distingue `character` e `object`, mas essa
  informação não identifica qual trait de um objeto foi enfraquecido.
- `WeakenedTrait.traitId` aceita qualquer texto não vazio. A projeção existente
  usa `VIG`/`resistencia` em contextos de personagem, portanto esses valores
  não são um identificador seguro de Toughness de objeto.
- `recoverWeakenedTraitList` aplica a recuperação automática a toda entrada não
  progressiva. Não há hoje um contrato para reparo manual.

## Decisão SDD

1. Adicionar `recoveryPolicy?: "automatic" | "manual"` a `WeakenedTrait`.
2. O campo é opcional para preservar sessões e eventos legados; ausência
   significa `automatic`, mantendo o comportamento atual.
3. `manual` impede somente a recuperação automática no fim do turno. A entrada
   continua disponível para projeção, restauração explícita e remoção por
   evento de reparo/cura.
4. A política é por entrada, não por participante. Assim, uma entrada manual
   de Toughness não congela outros traits do mesmo objeto.
5. O runtime não inferirá a política de `kind`, `VIG`, `resistencia`,
   `traitId`, descritores ou ID do objeto. A resolução que conhece a semântica
   do alvo deve fornecer o marcador explicitamente.

## Invariantes

- Entradas legadas sem `recoveryPolicy` continuam recuperando como antes.
- Entradas `manual` não perdem pontos nem são removidas pelo avanço de turno.
- Uma entrada automática de outro trait no mesmo objeto continua recuperando.
- `Progressive` continua suspendendo a recuperação enquanto ativo,
  independentemente da política.
- Validação rejeita políticas desconhecidas e preserva a regra de propriedades
  próprias do ledger.
- Clonagem e avanço permanecem imutáveis.

## TDD planejado

- RED para entrada manual em objeto que atualmente recuperaria.
- GREEN para entrada automática no mesmo objeto recuperar um ponto.
- GREEN para política manual em personagem também bloquear a recuperação, sem
  acoplar a regra ao `kind`.
- Regressão para ausência de política, `Progressive` e imutabilidade.
- Regressão de validação para valor inválido e propriedade herdada.

## Fora de escopo e incertezas

- Não mapear `traitId` para Toughness nesta fatia.
- Não alterar ainda todos os contratos de entrada dos executores de poder para
  transportar a política; isso será a próxima fatia de propagação do marcador.
- Não criar reparo automático, inventário de objetos, auditoria, replay ou UI.

## Links

- [[_Pesquisa - Weaken Object Recovery Policy]]
- [[_Pesquisa - Afeta Objetos em Weaken]]
- [[_Pesquisa - Weaken Aggregate Recovery]]
- [[10 Backlog Priorizado - Plataforma M&M]]
