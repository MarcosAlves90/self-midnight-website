# Design: elegibilidade de alvo em Nulificar

**Data:** 2026-09-04  
**Status:** aprovado para implementação incremental

## Contexto

`executePowerNullify` já resolve o ataque e a oposição, mas a request ainda
não informa os descritores nem se o efeito alvo é Inato. Assim, um caller
poderia resolver uma nulificação contra qualquer efeito, inclusive um alvo que
o livro exclui.

## Fonte normativa

Fonte primária: [Mutants & Masterminds Deluxe Hero's Handbook — PDF em inglês](https://drive.google.com/file/d/1cYcomJq3UV_Mszjf7L-CgR9prU2bvcM0/view?usp=drive_link).

- Capítulo 6, seção _Descriptors_, p. 143: descritores têm impacto quando um
  efeito funciona apenas sobre ou com efeitos de um descritor particular.
- Capítulo 6, seção _Nullify_, pp. 173–174: Nulificar escolhe um descritor,
  pode desligar um efeito desse descritor por uso e não pode Nulificar efeitos
  Inatos.

Essas regras são registradas por paráfrase, sem copiar trecho extenso.

## Objetivo da fatia

Adicionar uma pré-condição determinística antes do ataque:

1. o poder de Nulificar precisa possuir ao menos um descritor;
2. o efeito alvo precisa possuir ao menos um descritor em comum;
3. alvo Inato é rejeitado.

O pré-voo não consome ação nem rolagem. Isso trata uma request inelegível como
configuração/seleção inválida, uma decisão de produto explícita até existir um
fluxo de mesa para erros de alvo.

## Contrato proposto

`PowerNullifyTarget` passa a exigir:

- `descriptors: readonly string[]`;
- `innate: boolean`.

A comparação é exata após normalizar espaços externos, caixa e acentos. A
normalização é uma conveniência de entrada do produto; não cria hierarquia
semântica entre descritores. O resultado da fatia anterior não muda quando a
pré-condição é satisfeita.

## Invariantes

- Descritores devem ser strings não vazias; o poder e o alvo não podem ter
  listas vazias para esta operação.
- `innate: true` sempre falha antes do ataque.
- Incompatibilidade de descritor sempre falha antes do ataque.
- A request e o alvo continuam imutáveis.
- `Broad`, `Simultaneous`, Área e outros extras não são inferidos por uma lista
  comum de descritores.

## Fora de escopo

- suporte a hierarquia ou equivalência narrativa de descritores;
- escolha automática do descritor pelo alvo;
- `Broad`, `Simultaneous`, `Area`, `Concentration`, `Effortless`, `Precise`,
  `Randomize`, `Selective`, `Sustained`, `Side Effect` e outros extras/flaws;
- aplicação persistente, reativação, contra-ataque/reação, geometria, UI e
  armazenamento.

## Critérios de aceite

- descritor com mesma semântica textual após normalização permite a resolução;
- nenhum descritor comum rejeita a request antes de consumir ação/roller;
- poder sem descritor rejeita a request antes de consumir ação/roller;
- alvo Inato rejeita a request antes de consumir ação/roller;
- todos os testes da fatia anterior e a regressão permanecem verdes.
