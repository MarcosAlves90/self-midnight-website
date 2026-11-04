# Auxílio de equipe — Design

## Objetivo

Representar um teste liderado por um personagem com ajudantes independentes,
aplicando o bônus de cada teste bem-sucedido contra CD 10.

## Fonte normativa

- `LIVRO — Cap. 1, p. 10:` o líder faz o teste normalmente e cada ajudante faz
  o mesmo teste contra CD 10.
- `LIVRO — Cap. 1, p. 10:` um ajudante bem-sucedido concede +2; a cada 10
  pontos pelos quais superar a CD, o bônus aumenta em +1.
- `LIVRO — Cap. 1, p. 10:` o mestre pode limitar a quantidade de ajudantes
  conforme a tarefa e as condições.

## Escopo

- receber um teste do líder e uma lista explícita de ajudantes;
- resolver o líder contra seu alvo original;
- resolver cada ajudante contra CD 10;
- calcular e devolver o bônus individual e o total de auxílio.

## Fora de escopo

- escolher automaticamente o líder ou quais personagens podem ajudar;
- impor limite de ajudantes ou declarar ajuda impossível;
- aplicar o bônus ao resultado do líder automaticamente;
- carregar fichas, estado de sessão, consequências ou histórico.

## Contrato

```ts
interface TeamworkHelperRequest {
  label: string;
  kind: CheckKind;
  modifiers: readonly CheckModifier[];
}

interface TeamworkCheckRequest {
  leader: Omit<CheckRequest, "d20">;
  helpers: readonly TeamworkHelperRequest[];
}

interface TeamworkHelperResolution {
  request: TeamworkHelperRequest;
  check: ResolutionResult;
  bonus: number;
}

interface TeamworkCheckResolution {
  request: TeamworkCheckRequest;
  leader: ResolutionResult;
  helpers: readonly TeamworkHelperResolution[];
  totalHelperBonus: number;
}
```

## Invariantes

- toda entrada é validada antes da primeira rolagem;
- o líder usa o alvo recebido e cada ajudante usa CD 10;
- cada participante faz uma única rolagem;
- falha do ajudante fornece +0; sucesso fornece pelo menos +2;
- resultado total de 20–29 fornece +3, 30–39 +4 e assim por diante;
- request e coleções aninhadas não são mutadas.
