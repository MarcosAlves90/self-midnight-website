# Design: Grau Limitado em Aflição

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Fonte primária

O [PDF primário em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link), Cap. 6, p. 150, define a falha `Limited Degree`: uma aplicação limita a Aflição a no máximo dois graus; duas aplicações limitam a no máximo um grau.

## Problema

O catálogo já oferecia `grau-limitado`, mas o executor sempre criava e selecionava os três graus da Aflição. Uma falha de três graus podia, portanto, aplicar uma condição que o poder comprado não deveria alcançar.

## Decisão

- O número de aplicações é a soma da graduação efetiva das instâncias de `grau-limitado` que alcançam `aflicao`; instâncias sem graduação explícita valem uma aplicação.
- O teto efetivo é 3 sem aplicações, 2 com uma aplicação e 1 com duas ou mais.
- `createStages` deriva somente os estágios até o teto; uma falha maior seleciona o maior estágio permitido, mantendo a regra de substituição por grau.
- A mesma contagem de aplicações compartilhada por `Condição Extra` é usada pela UI, que oculta graus não comprados e respeita a graduação do modificador.
- `Cumulativa` continua somando o grau da nova falha ao maior estágio existente, mas nunca ultrapassa o teto; `Progressiva` ainda permite o salvamento de manutenção quando o estágio máximo já foi alcançado, sem inventar um novo grau.

## Invariantes

1. Sem `grau-limitado`, a Aflição continua com três estágios.
2. O escopo `appliesTo` é respeitado; uma falha limitada aplicada a outro efeito não altera a Aflição.
3. Uma instância de graduação 2 representa duas aplicações e reduz o teto a um grau.
4. O teto é aplicado antes da rolagem/consequência, e a entrada do poder permanece imutável.
5. Configurações e condições de graus ocultos não são aplicadas enquanto o teto estiver ativo.

## Não objetivos

- Alterar o custo calculado do modificador.
- Impedir a edição de opções de graus que poderão voltar a ficar disponíveis se o modificador for removido.
- Implementar `Enfraquecer`, recuperação temporal ou histórico/replay.
