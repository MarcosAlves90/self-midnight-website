# Testes opostos — Design

## Objetivo

Representar no motor a resolução de dois testes que competem entre si, mantendo as duas rolagens e o critério de desempate auditáveis.

## Fonte normativa

- `LIVRO — Cap. 1, p. 14:` em um teste oposto, ambos fazem seus testes contra o resultado do outro; o maior resultado vence.
- `LIVRO — Cap. 1, p. 14:` em empate, vence o personagem com maior bônus; se os bônus forem iguais, uma rolagem de d20 decide: 1–10 para um lado e 11–20 para o outro.

## Escopo

- adicionar request com dois lados nomeados, tipo de teste e modificadores;
- fazer duas rolagens, ou três quando houver empate completo;
- produzir um `ResolutionResult` para cada lado contra o total do oponente;
- preservar o critério e o d20 de desempate no resultado;
- reutilizar a resolução comum para margem, grau, natural e explicação.

## Fora de escopo

- oposição de rotina, teste comparativo sem sorte ou auxílio de equipe;
- impor que ambos os lados usem a mesma perícia;
- aplicar consequências, estado de sessão ou log persistido;
- escolher automaticamente qual lado representa o “alto” no desempate — a ordem da request define isso.

## Contrato

```ts
interface OpposedCheckSideRequest {
  label: string;
  kind: CheckKind;
  modifiers: readonly CheckModifier[];
}

interface OpposedCheckRequest {
  first: OpposedCheckSideRequest;
  second: OpposedCheckSideRequest;
}

interface OpposedCheckResolution {
  request: OpposedCheckRequest;
  first: ResolutionResult;
  second: ResolutionResult;
  winner: "first" | "second";
  tieBreak?: { d20: number; winner: "first" | "second" };
}
```

## Invariantes

- o total de cada lado é comparado ao total do outro;
- empate de total não escolhe vencedor por ordem acidental;
- empate de total e bônus consome um único d20 de desempate;
- o primeiro lado vence com desempate 1–10, o segundo com 11–20;
- uma request inválida não inicia o roller e nenhuma entrada é mutada.
