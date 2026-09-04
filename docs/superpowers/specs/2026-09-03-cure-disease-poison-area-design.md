# Design: Cura de doença e veneno com Área

**Data:** 2026-09-03  
**Status:** aprovado para implementação

## Contexto

O motor já representa a proteção de `Cura` contra doença e veneno como um
modificador temporário de uso único. A operação unitária rejeita poderes com o
extra `Área`, mas ainda não há uma operação equivalente para selecionar vários
alvos. Isso deixa o contrato incompleto para a combinação suportada pelo poder.

## Decisão

Adicionar `executePowerCureDiseasePoisonArea`, com seleção explícita e ordenada
de `targetIds`.

- A operação exige o efeito `cura` e o modificador `area` aplicado ao efeito.
- Cada alvo recebe seu próprio modificador temporário de valor igual ao rank.
- Cada modificador se aplica somente a `salvamento` com descritor `doença` ou
  `veneno` e é consumido no próximo teste compatível.
- A execução consome uma única ação da Cura e compartilha a guarda de uma Cura
  por turno do ator.
- A entrada é imutável; o resultado retorna eventos independentes por alvo.
- Alvos devem ser participantes da sessão e não podem ser repetidos.
- Ressurreição e Estabilizar continuam fora do escopo desta operação de bônus,
  assim como já ocorre na Cura com Área.

## Contrato de resultado

O resultado expõe `bonus` como o valor aplicado a cada alvo e
`bonusByTarget` para tornar explícito o mapeamento da área. A lista `events`
contém exatamente um `apply-temporary-modifier` por alvo, na ordem solicitada.

## Invariantes e falhas

1. Nenhum estado de sessão ou encontro é alterado quando a validação falha.
2. Uma lista vazia ou com IDs duplicados é inválida.
3. Um alvo ausente na sessão é rejeitado antes da criação de qualquer evento.
4. Uma segunda Cura do mesmo ator no mesmo turno falha pela guarda já existente.
5. O modificador é consumido pelo próximo salvamento compatível, mantendo-se
   disponível para descritores não relacionados.

## Não objetivos

- Não alterar a resolução de Cura normal nem a Cura unitária.
- Não introduzir rolagem adicional para o bônus de doença/veneno.
- Não modelar alcance geométrico ou linha de efeito; a seleção válida de alvos
  continua sendo responsabilidade do chamador, como na operação de Cura com
  Área existente.
