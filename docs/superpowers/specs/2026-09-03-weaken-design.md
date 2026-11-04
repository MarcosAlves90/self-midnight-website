# Design: Enfraquecer

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte primária

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 186, define `Weaken`: é um ataque de alcance perto, seguido de Fortitude ou Vontade contra CD `10 + graduação de Enfraquecer`. Em caso de falha, o alvo perde pontos de poder da característica afetada iguais à diferença entre o resultado e a CD, até o máximo da graduação; falhas sucessivas acumulam até esse máximo. Os pontos retornam à taxa de 1 por rodada no fim do turno do alvo.

## Problema

`enfraquecer` existe no catálogo, mas não há execução de ataque + salvamento nem representação do saldo temporariamente perdido de uma característica. `TemporaryModifier` representa modificadores de testes e não deve ser usado como substituto desse saldo.

## Decisão

- Adicionar `weakenedTraits` ao estado transitório do participante, com identidade, alvo, pontos perdidos, máximo, origem e aplicação imutável.
- A operação `executePowerAttackWithWeaken` reutiliza o ataque existente; somente um acerto abre o salvamento de Fortitude/Vontade.
- A característica afetada é um `traitId` explícito da request, validado como texto não vazio. Isso evita inventar um catálogo de características e permite que atributos, perícias e poderes sejam adaptados em fatias futuras.
- A perda é `min(max(0, CD - resultado), graduação - pontos já perdidos)`. Aplicações do mesmo poder, efeito e característica compartilham uma entrada de ledger e acumulam até o máximo.
- No fim do turno do alvo, `advanceSessionTurnDurations` recupera 1 ponto de cada entrada ativa e remove entradas zeradas.
- A UI do construtor passa a registrar resistência e característica alvo em `effectOptions`; a resolução recebe o `traitId` explícito para preservar o contrato de domínio.

## Invariantes

1. Um ataque que erra não rola salvamento nem altera a sessão.
2. Salvamento bem-sucedido não perde pontos.
3. A perda nunca é negativa nem ultrapassa a graduação do efeito.
4. Aplicações sucessivas do mesmo poder/efeito/característica acumulam e não ultrapassam o máximo.
5. A recuperação ocorre somente no fim do turno do participante afetado e não altera a entrada original.
6. O estado de Enfraquecer permanece separado de condições e modificadores consumíveis de testes.

## Não objetivos

- Aplicar automaticamente a redução aos valores derivados da ficha, perícias ou poderes; os adaptadores de cada trait serão fatias posteriores.
- Implementar `Progressiva`, `Simultâneo`, `Amplo`, `Afeta Objetos`, `Incurável` ou reparo de objetos.
- Persistir histórico/replay, autorização ou UI operacional do encontro.
