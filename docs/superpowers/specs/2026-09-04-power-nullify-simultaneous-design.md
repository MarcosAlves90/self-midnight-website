# Power Nullify Simultaneous Design

**Data:** 2026-09-04  
**Fonte normativa:** Mutants & Masterminds Deluxe Hero's Handbook, PDF
primário em inglês, Cap. 6, p. 173.

## Regra coberta

O extra `Simultaneous` permite que Nulificar neutralize todos os efeitos de um
descritor particular de uma vez. O custo indicado no livro é +1 por graduação.

Esta fatia interpreta “de uma vez” como uma ação/ataque de Nulificar com uma
oposição independente para cada efeito elegível explicitamente fornecido pelo
caller. O livro define a capacidade de atingir os efeitos simultaneamente,
mas não define um resultado agregado para uma lista mista de sucessos e
falhas; por isso, o contrato retorna o resultado de cada oposição.

## Contrato

`executePowerNullifySimultaneous` recebe uma solicitação com vários
`PowerNullifyTarget`s e exige:

- modifier `simultaneo` aplicado ao efeito `nulificar`;
- lista não vazia, sem IDs de efeito duplicados;
- descritor compatível e efeito não Inato em cada alvo;
- perfil normal de Nulificar: ação padrão e alcance à distância.

O executor faz um único ataque. Em caso de miss, não executa oposições. Em
caso de acerto, resolve uma oposição por efeito, preservando resistência de
usuário/sujeito e os modificadores fornecidos. O resultado é puro e a ação
consumida uma única vez.

## Limites

`targetId` continua sendo a identidade técnica do usuário/sujeito. Área,
geometria, Broad, Precise, alcance, múltiplas criaturas, persistência,
reativação, replay, auditoria e UI ficam fora desta fatia. O domínio não
desliga efeitos externos implicitamente; ele retorna decisões por efeito.

## TDD

Casos obrigatórios:

- sem `Simultaneous`, a operação falha antes do ataque;
- alvo vazio, duplicado, Inato ou com descritor incompatível falha antes do
  ataque;
- um miss faz uma única rolagem e não abre oposições;
- um hit consome uma ação padrão e resolve uma oposição por alvo;
- resistências de usuário e sujeito continuam distintas;
- sucessos e falhas mistos são preservados por alvo, sem resultado agregado
  inventado;
- entrada e encounter permanecem imutáveis.
