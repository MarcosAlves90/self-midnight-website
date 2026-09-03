# Resultados naturais de d20 — Design

## Objetivo

Representar no resultado do teste os efeitos de 1 e 20 naturais de Mutantes & Malfeitores 3e sem confundir a face do dado com o total modificado.

## Fonte normativa

- `LIVRO — Cap. 1, p. 13; Cap. 8, p. 186:` 20 natural em um teste é sucesso crítico: calcula-se o grau e eleva-se um passo, podendo transformar uma falha pequena em sucesso.
- `LIVRO — Cap. 8, p. 186:` 20 natural em ataque é acerto automático e ameaça de crítico; 1 natural em ataque é falha automática, independentemente do total.

## Escopo

- adicionar `naturalResult` ao resultado do núcleo;
- elevar graus de 20 natural preservando a representação assinada atual;
- garantir sucesso automático para ataque com 20 e falha automática para ataque com 1;
- incluir o resultado natural na explicação apenas quando aplicável;
- manter testes de perícia, salvamento e defesa sem falha automática em 1.

## Fora de escopo

- confirmar ameaça de crítico com uma segunda rolagem;
- aplicar escolha de crítico, dano, condição ou consequência;
- implementar Improved Critical ou outras vantagens que alterem a ameaça;
- adicionar uma regra opcional de falha crítica para testes não ofensivos.

## Contrato

```ts
type NaturalResult =
  | "none"
  | "critical-success"
  | "attack-threat"
  | "attack-failure";
```

## Invariantes

- `naturalResult` depende exclusivamente da face natural e do tipo do teste;
- 20 natural em teste não ofensivo eleva apenas um passo do grau calculado;
- 20 natural em ataque produz `hit` mesmo quando o total fica abaixo da defesa;
- 1 natural em ataque produz `miss` mesmo quando o total supera a defesa;
- nenhuma consequência de crítico é aplicada automaticamente nesta camada.
