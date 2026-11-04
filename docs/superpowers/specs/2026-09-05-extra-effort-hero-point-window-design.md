# Design: janela de ponto heroico para Esforço Extra

**Data:** 2026-09-05
**Status:** aprovado para implementação
**Fonte normativa:** _Mutants & Masterminds Deluxe Hero’s Handbook_, PDF em inglês, Cap. 1, p. 20.

## Problema

O livro permite gastar um ponto heroico no início do turno seguinte ao
Esforço Extra para remover a fadiga que seria aplicada. O runtime, porém,
executa `apply-extra-effort-fatigue` dentro de `advanceEncounterTurn` antes de
devolver o novo turno. Não existe uma escolha explícita entre a transição
automática e o `Recover`.

## Contrato

`AdvanceEncounterTurnOptions.recoverPendingExtraEffortFatigue` representa a
decisão do jogador para o participante que acabou de se tornar ativo:

- `true` cancela exatamente uma unidade pendente, consumindo um ponto heroico,
  antes da aplicação automática;
- as unidades pendentes restantes continuam sendo aplicadas normalmente;
- sem pendência, a opção não consome ponto e é um no-op;
- saldo vazio falha antes de alterar a sessão.

O resultado expõe `extraEffortFatigueRecovered` (`0` ou `1`) e mantém
`fatigueApplied` como a quantidade efetivamente aplicada naquele avanço.

## Decisão

- adicionar o evento baixo nível `cancel-extra-effort-fatigue`, que decrementa
  uma unidade e preserva `usedTurnKey`;
- aplicar `spend-hero-point` com propósito `recovery` seguido do cancelamento
  somente dentro da janela do participante ativo;
- manter `apply-extra-effort-fatigue` responsável pela escada de condições e
  pelo restante da pendência;
- não adicionar relógio oculto à `SessionState`: a janela é definida pelo
  orquestrador de turno, que já conhece o participante ativo.

## Critérios de aceite

- uma pendência + decisão afirmativa resulta em zero fadiga aplicada, zero
  pendência e um ponto a menos;
- duas pendências resultam em uma cancelada e uma aplicada;
- decisão ausente mantém o comportamento anterior;
- sem pendência não há gasto;
- saldo vazio não muta a entrada;
- evento e avanço preservam imutabilidade e participantes não relacionados.

## Fora de escopo

UI, histórico persistente, replay, autorização de quem pode gastar o ponto e
reconciliação do campo numérico `fatigue` com fontes externas.

## Links

- [[_Pesquisa - Extra Effort Hero Point Window]]
- [[_Pesquisa - Extra Effort Fatigue Progression]]
- [[_Pesquisa - Hero Point Recovery Aliases]]
