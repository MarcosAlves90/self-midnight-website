# Design: Projeção de Enfraquecer em perícias

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte primária

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 186, define que `Weaken` reduz temporariamente um traço e que os pontos perdidos retornam 1 por rodada no fim de cada turno do alvo. No Cap. 3, p. 107, a graduação da habilidade é adicionada ou subtraída de rolagens relacionadas; a mesma seção explica que a graduação da habilidade entra em perícias baseadas nela. O efeito, portanto, precisa chegar à projeção de valores antes da rolagem, não somente ficar registrado no ledger.

## Problema

O slice anterior registra perdas em `SessionState.weakenedTraits`, mas as resoluções de perícias continuam usando os valores permanentes da ficha. Uma perícia baseada em uma habilidade enfraquecida e uma perícia diretamente enfraquecida produzem resultados incorretos.

## Decisão

- Expor `getWeakenedTraitPoints`, que soma as entradas ativas do participante para uma identidade de traço normalizada.
- Tornar a sessão e o participante opcionais nos requests de resolução, mantendo compatibilidade com chamadas fora de encontro; quando fornecidos, ambos são obrigatórios.
- Em `getCharacterSkillCheckModifiers`, subtrair as perdas da habilidade associada e da própria perícia, mantendo `Outros` inalterado.
- Propagar a sessão para resoluções normal, fixa, Maestria, equipe e oposição. Na resolução comparativa, subtrair a perda da própria perícia antes de comparar ranks.
- Usar os IDs existentes da ficha (`FOR`, `INVESTIGACAO`, etc.) como `traitId`; a comparação ignora caixa e acentos, mas não inventa aliases entre nomes e IDs.
- Não clamar o valor em zero: a fonte permite habilidades chegarem até -5, e o tratamento de debilitado exige uma fatia posterior.

## Invariantes

1. Sem sessão, todas as resoluções preservam exatamente o comportamento anterior.
2. Com sessão, cada entrada ativa reduz somente o traço do mesmo participante e ID.
3. Perdas de múltiplas fontes somam, sem mutar ficha, sessão ou requests.
4. Uma habilidade enfraquecida afeta o modificador da habilidade em qualquer perícia que a use.
5. Uma perícia enfraquecida afeta somente sua própria graduação.
6. `Outros`, bônus circunstanciais e dados permanentes não são alterados pela projeção.

## Não objetivos

- Projetar ainda a perda em defesas, iniciativa, dano, poderes ou equipamentos.
- Aplicar condições especiais de habilidades debilitadas, como colapso ou morte.
- Criar aliases livres ou resolver automaticamente qual traço o usuário quis dizer.
- Persistir histórico/replay ou mudar a recuperação já implementada.
