# Especificação — restrições de ataque por Absent Ability

## Fonte normativa

O PDF inglês fornecido pelo usuário, _Mutants & Masterminds Deluxe Hero's
Handbook_, Capítulo 3, p. 109, estabelece que:

- uma criatura sem Fighting não pode fazer ataques corpo a corpo, mas pode
  fazer ataques à distância se tiver Dexterity;
- uma criatura sem Dexterity não pode manipular objetos e, portanto, não pode
  fazer ataques físicos.

Esta especificação trata apenas de `Absent Ability` explícita no estado de
sessão. `Debilitated`, rank negativo, condição e ausência de snapshot não
substituem esse metadado.

## Contrato

`getSessionAttackRestriction(session, participantId, range)` continua sendo a
consulta pura para o alcance lógico do ataque:

| Metadado explícito | Alcance             | Resultado            |
| ------------------ | ------------------- | -------------------- |
| `LUT` ausente      | `close`             | `close-forbidden`    |
| `DES` ausente      | `close` ou `ranged` | `physical-forbidden` |
| os demais casos    | qualquer            | `none`               |

O resultado `physical-forbidden` tem precedência quando `DES` ausente e `LUT`
ausente coexistem, pois expressa a restrição mais ampla. Ataques `other` não
são classificados como físicos por este contrato e permanecem `none`.

`assertSessionAttackAllowed` rejeita somente os dois resultados proibidos com
mensagens estáveis e não muta a sessão. Restrições existentes de
`Debilitated Fighting` continuam produzindo `close-forbidden`.

## Fora de escopo

- impedir ataques diretos que não passem pelo fluxo de `PowerAttackUseRequest`;
- inferir ausência a partir de `rank`, `label`, `condition` ou tipo de
  participante;
- automatizar a falha de qualquer check genérico;
- projetar imunidades, dano de objetos, fadiga, UI ou Firebase.

## Invariantes

- participante não relacionado continua sem restrição;
- `ranged` com apenas `LUT` ausente continua permitido;
- `other` continua permitido para `DES` ou `LUT` ausentes;
- consultar e rejeitar não alteram o estado de sessão.
