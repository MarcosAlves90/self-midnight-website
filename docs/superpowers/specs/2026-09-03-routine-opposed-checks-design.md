# Oposição de rotina — Design

## Objetivo

Representar a oposição em que somente o personagem ativo faz uma rolagem e o
oponente inconsciente ou passivo fornece uma CD igual a `10 + modificador`.

## Fonte normativa

- `LIVRO — Cap. 1, p. 14:` na oposição de rotina, a CD do teste do personagem
  ativo é o modificador do personagem que se opõe +10, como em um teste de
  rotina.
- `LIVRO — Cap. 1, p. 14:` testes opostos ativos continuam sendo uma opção
  quando o personagem está ciente e se concentra na disputa.

## Escopo

- adicionar um request com lado ativo e lado de rotina;
- resolver uma única rolagem do lado ativo;
- construir a CD passiva como `10 + soma dos modificadores do lado de rotina`;
- devolver o resultado detalhado do teste ativo e o total passivo auditável;
- reutilizar `resolveCheck` para margem, grau, resultado natural e explicação.

## Fora de escopo

- decidir se a ficção permite rotina;
- carregar fichas, estado de sessão ou consequências;
- substituir a oposição normal entre dois personagens atentos;
- aplicar bônus de circunstância automaticamente.

## Contrato

```ts
interface RoutineOpposedCheckRequest {
  active: OpposedCheckSideRequest;
  routine: OpposedCheckSideRequest;
}

interface RoutineOpposedCheckResolution {
  request: RoutineOpposedCheckRequest;
  active: ResolutionResult;
  routine: {
    label: string;
    modifierTotal: number;
    total: number;
    mode: "routine";
  };
  winner: "active" | "routine";
}
```

## Invariantes

- o lado de rotina nunca chama o roller;
- o lado ativo usa exatamente uma rolagem, ou o roller padrão;
- a CD ativa é `10 + modifierTotal` do lado de rotina;
- o total passivo não é tratado como um segundo teste contra o ativo;
- request e coleções aninhadas não são mutadas;
- entradas inválidas são rejeitadas antes da rolagem.
