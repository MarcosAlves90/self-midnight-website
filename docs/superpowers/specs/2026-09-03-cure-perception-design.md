# Design — Cura com Alcance de Percepção

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** Cura unitária à distância com o modificador Percepção

## Contexto

O livro de Mutantes & Malfeitores 3ª edição trata Percepção, aplicada à Cura à
Distância, como a exceção que remove o ataque de toque. O catálogo da plataforma
representa essa regra pelo modificador `percepcao-extra`, enquanto a Cura
continua com o alcance efetivo `distancia`. A Cura unitária já resolve a
rolagem, a ação, o limite por turno e a transição de condições, mas não havia
uma fronteira que validasse o extra e registrasse que a cena tornou o alvo
perceptível.

## Decisão

Adicionar `executePowerCureAtPerception`, uma operação dedicada que exige o
perfil efetivo de Cura à distância, o modificador `percepcao-extra` e uma
confirmação explícita:

```ts
interface PowerCureAtPerceptionUseRequest extends PowerCureUseRequest {
  perception: { kind: "perception"; targetPerceived: true };
}
```

A operação exige que o perfil efetivo do efeito tenha alcance `distancia`, que o
modificador `percepcao-extra` se aplique ao efeito e que
`perception.targetPerceived` seja exatamente `true`. Depois delega à resolução
unitária de Cura sem ataque de toque. A delegação preserva uma rolagem, uma ação
de encontro, o ledger de uma Cura por turno, os efeitos de Energizante e as
transições já existentes.

## Invariantes

- Alcance diferente de `distancia` falha antes do roller.
- Ausência do modificador `percepcao-extra` falha antes do roller.
- Confirmação ausente, malformada ou de alvo não percebido falha antes do
  roller.
- Não há rolagem ou ação de ataque de toque.
- Uma chamada consome no máximo uma ação de encontro e a trava de uma Cura por
  turno continua válida.
- Ressurreição, Estabilizar, Área e demais combinações especiais permanecem
  explícitas e fora deste contrato unitário.
- O domínio não deduz visão, sensores, cobertura, linha de efeito, distância,
  autorização ou percepção; esses dados pertencem à cena/camada chamadora.
- Inputs permanecem imutáveis.

## Fora de escopo

- Geometria, alcance numérico, cobertura, linha de efeito e autorização.
- Área, Seletivo, Ressurreição, Estabilizar, Empático e Persistente combinados
  com Percepção.
- Percepção para ataques ou outros poderes.
- Histórico, persistência, sincronização, replay e UI.
