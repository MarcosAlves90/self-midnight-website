# Teste de rotina de perícia — Design

## Objetivo

Representar o teste de rotina de Mutantes & Malfeitores como uma operação determinística separada da rolagem sob pressão.

## Fonte normativa

- `LIVRO — Cap. 1, p. 13:` em circunstâncias de rotina, calcula-se o resultado como se o d20 mostrasse 10, eliminando a rolagem e as falhas aleatórias; quando o resultado não é suficiente, o jogador pode optar por rolar.

## Escopo

- adicionar `resolveRoutineSkillCheck` à API de perícias;
- reutilizar a mesma validação, composição e fórmula de `resolveSkillCheck`;
- marcar o resultado com `mode: "routine"`;
- garantir que nenhuma fonte aleatória seja consultada.

## Fora de escopo

- decidir automaticamente se uma situação é de rotina;
- aplicar rotina a ataques, salvamentos ou efeitos de poder;
- modelar Skill Mastery ou outras vantagens que alteram a política;
- criar uma nova regra de fallback: o chamador escolhe entre rotina e rolagem.

## Contrato

```ts
interface RoutineSkillCheckResolution extends SkillCheckResolution {
  mode: "routine";
}

function resolveRoutineSkillCheck(
  request: SkillCheckRequest,
): RoutineSkillCheckResolution;
```

## Invariantes

- o d20 efetivo da rotina é sempre 10;
- `naturalResult` permanece `none`;
- o cálculo de modificadores, CD, margem e grau é o mesmo da rolagem comum;
- a request e seus dados aninhados não são mutados;
- o chamador pode optar pela API normal quando a rotina não for suficiente.
