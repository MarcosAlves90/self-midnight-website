# Design — Cura com Alcance de Percepção

**Data:** 2026-09-03  
**Status:** aprovado para implementação  
**Escopo:** Cura unitária com alcance efetivo `percepcao`

## Contexto

O livro de Mutantes & Malfeitores 3ª edição trata Percepção como a exceção que
remove o ataque de toque exigido por Cura à Distância. O modelo de efeitos já
aceita o alcance `percepcao`, e a Cura unitária já resolve a rolagem, a ação, o
limite por turno e a transição de condições, mas não há uma fronteira que
valide esse alcance e registre que a cena tornou o alvo perceptível.

## Decisão

Adicionar `executePowerCureAtPerception`, uma operação dedicada que recebe o
request normal de Cura mais uma confirmação explícita:

```ts
interface PowerCureAtPerceptionUseRequest extends PowerCureUseRequest {
  perception: { kind: "perception"; targetPerceived: true };
}
```

A operação exige que o perfil efetivo do efeito tenha alcance `percepcao` e que
`perception.targetPerceived` seja exatamente `true`. Depois delega à resolução
unitária de Cura sem ataque de toque. A delegação preserva uma rolagem, uma ação
de encontro, o ledger de uma Cura por turno, os efeitos de Energizante e as
transições já existentes.

## Invariantes

- Alcance diferente de `percepcao` falha antes do roller.
- Confirmação de alvo não percebido ou objeto com campos extras falha antes do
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
