# Design — Cura em Área

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** operação de domínio para alvos múltiplos

## Contexto

O catálogo já possui o extra comum `area`, mas Cura só aceita um alvo e não
possui uma operação que represente a aplicação do mesmo efeito a várias
criaturas. O livro descreve Área como um modificador que faz o efeito funcionar
em uma área; para Cura, os alvos escolhidos recebem o benefício do efeito.

## Decisão

Adicionar `executePowerCureArea` como uma fronteira explícita. O request recebe
`targetIds` como lista ordenada e sem duplicatas. A operação exige `area` no
poder, resolve uma única Cura contra CD 10, consome uma única ação e aplica os
graus resultantes a cada alvo. O resultado informa a cura agregada e por alvo,
além dos eventos em ordem.

Esta primeira fatia cobre recuperação de Dano, penalidades de Resistência e o
backlash de Energizante por alvo. Ressurreição, Estabilizar automático, alcance
geométrico e autorização de quais criaturas estão na área permanecem contratos
separados.

## Invariantes

- Lista vazia, duplicada, alvo ausente ou poder sem `area` falha antes da
  rolagem, da ação e de qualquer evento de sessão.
- Uma rolagem e uma ação servem a toda a operação; uma falha não altera nenhum
  alvo.
- Cada alvo recebe até o número de graus obtido, independentemente dos demais;
  graus não são compartilhados nem consumidos entre alvos.
- A lista de entrada, o poder, o encontro e a sessão não são mutados.
- O extra `energizante` não permite que o ator cure a própria fadiga; fadiga
  removida de outro alvo gera uma condição separada no ator.
- A operação não infere posição, raio, linha de efeito ou seleção de alvos.

## Fora de escopo

- Cálculo de raio/forma, distância, linha de efeito e seleção pela cena/UI.
- Área combinada com Ressurreição ou Estabilizar.
- Histórico, persistência, sincronização, replay e autorização de alvo.
