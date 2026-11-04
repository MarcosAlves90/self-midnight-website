# Múltiplas consequências de ataque — Design

## Objetivo

Aplicar uma lista explícita de consequências após um ataque, preservando a ordem dos eventos e reutilizando o núcleo comum de aplicação já usado por salvamentos.

## Escopo

- adicionar `applyAttackConsequences`;
- validar lista não vazia e cada item pelo núcleo compartilhado;
- aplicar somente em `hit` e retornar no-op em `miss`;
- manter `applyAttackConsequence` compatível como wrapper de um item;
- preservar imutabilidade e ausência de estado parcial.

## Fora de escopo

- inferir dano por rank, efeito, nome ou descrição;
- calcular resistência, dano de resistência, Aflição ou manobras;
- executar ação de encontro ou persistir log;
- alterar salvamentos.

## Contrato proposto

```ts
function applyAttackConsequences(
  state: SessionState,
  resolution: AttackResolution,
  consequences: readonly AttackConsequence[],
): AttackConsequencesResult;
```

`hit` aplica os itens em sequência; `miss` retorna o mesmo estado e eventos vazios, validando a lista antes do no-op.

## Invariantes

- a lista não é vazia;
- eventos preservam a ordem recebida;
- consequência inválida posterior não expõe estado intermediário;
- `applyCombatConsequence` é a fonte única de validação/mapeamento;
- ataque e estado de sessão permanecem imutáveis.
