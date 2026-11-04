# Consequência explícita de ataque — Design

## Objetivo

Permitir que um ataque acertado aplique uma consequência declarada ao estado de sessão, reutilizando a mesma validação de dano, fadiga e condição usada por salvamentos.

## Escopo

- adicionar `AttackConsequence` compatível com as consequências existentes;
- aplicar dano, fadiga ou condição somente quando o ataque for `hit`;
- manter `miss` como no-op;
- centralizar validação e conversão para `SessionEvent` em um núcleo compartilhado;
- preservar `applySavingThrowConsequence` e suas mensagens.

## Fora de escopo

- inferir dano ou condição por `Power`, nome, descrição, categoria ou rank;
- calcular resistência, dano, graus naturais, manobras ou contra-ataque;
- resolver ou consumir ação de encontro;
- persistência, auditoria, UI ou Firebase.

## Contrato proposto

```ts
type AttackConsequence = SavingThrowConsequence;

interface AttackConsequenceResult {
  resolution: AttackResolution;
  consequence: AttackConsequence;
  state: SessionState;
  event: SessionEvent | null;
  changed: boolean;
}

function applyAttackConsequence(
  state: SessionState,
  resolution: AttackResolution,
  consequence: AttackConsequence,
): AttackConsequenceResult;
```

Um ataque `hit` produz uma transição explícita; um `miss` retorna o mesmo estado e nenhum evento, embora a consequência continue validada.

## Invariantes

- alvo da condição deve ser o `targetId` do ataque;
- quantidades de dano/fadiga são inteiros positivos;
- estado e consequência de entrada nunca são mutados;
- o mapeamento para `SessionEvent` é uma única fonte compartilhada com salvamentos;
- a resolução do ataque permanece separada da aplicação.
