# Uso de poder de ataque com consequências — Design

## Objetivo

Compor um uso de poder de ataque com uma lista explícita de consequências, preservando o resolvedor de ataque, o orçamento de ação e o estado de sessão como responsabilidades separadas.

## Escopo

- adicionar APIs singular e plural para consequência de ataque de poder;
- executar uma única rolagem e consumir uma única ação;
- aplicar consequências somente quando o resultado for `hit`;
- delegar aplicação ao `applyAttackConsequence(s)`;
- manter requests e estados de entrada imutáveis.

## Fora de escopo

- inferir dano, condição ou fadiga a partir do `Power`;
- calcular resistência, dano de resistência, Aflição ou manobra;
- selecionar consequência por grau (ataques usam hit/miss nesta fatia);
- persistência, log, UI ou Firebase.

## Contratos propostos

```ts
interface PowerAttackWithConsequencesRequest {
  use: PowerAttackUseRequest;
  consequences: readonly AttackConsequence[];
}

function executePowerAttackWithConsequences(...): PowerAttackWithConsequencesResult;
function executePowerAttackWithConsequence(...): PowerAttackWithConsequenceResult;
```

O resultado mantém `use` e a aplicação da sessão em campos separados. A API singular continua retornando um único evento.

## Invariantes

- o efeito é validado pelo perfil efetivo já compartilhado;
- resolução e consumo passam por `executePowerAttack`;
- `hit` aplica eventos na ordem e `miss` retorna no-op;
- erro de consequência não expõe transição parcial;
- nenhuma regra é derivada de texto editorial.
