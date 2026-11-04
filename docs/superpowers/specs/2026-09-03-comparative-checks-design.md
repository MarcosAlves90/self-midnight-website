# Testes comparativos — Design

## Objetivo

Representar disputas de capacidade em que os valores são comparados
diretamente, sem bônus de sorte; em empate, cada lado faz um d20.

## Fonte normativa

- `LIVRO — Cap. 1, p. 14:` quando o teste mede apenas as capacidades dos
  personagens, sem fator sorte, compara-se as graduações apropriadas.
- `LIVRO — Cap. 1, p. 14:` em graduações iguais, cada personagem rola 1d20 e
  vence o maior resultado.

## Escopo

- receber dois lados nomeados com uma graduação comparável;
- vencer imediatamente pelo maior valor quando houver diferença;
- em empate de graduação, rolar um d20 para cada lado;
- preservar as rolagens e representar explicitamente eventual empate de d20.

## Fora de escopo

- derivar automaticamente qual graduação ou perícia deve ser comparada;
- aplicar esforço extra, manobras, truques ou bônus circunstanciais;
- carregar fichas, estado de sessão, consequências ou histórico;
- inventar um rerrolar quando os dois d20 também forem iguais.

## Contrato

```ts
interface ComparativeCheckSideRequest {
  label: string;
  rank: number;
}

interface ComparativeCheckRequest {
  first: ComparativeCheckSideRequest;
  second: ComparativeCheckSideRequest;
}

interface ComparativeCheckTieBreak {
  firstD20: number;
  secondD20: number;
  winner: "first" | "second" | "tie";
}

interface ComparativeCheckResolution {
  request: ComparativeCheckRequest;
  winner: "first" | "second" | "tie";
  tieBreak?: ComparativeCheckTieBreak;
}
```

## Invariantes

- valores diferentes não consultam aleatoriedade;
- empate de graduação consome exatamente duas rolagens;
- d20 igual produz `winner: "tie"`, sem rerrolar implicitamente;
- labels e valores inválidos são rejeitados antes do roller;
- request e dados aninhados não são mutados.
