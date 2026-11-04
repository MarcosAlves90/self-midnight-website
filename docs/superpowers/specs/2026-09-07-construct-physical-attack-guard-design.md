# Design: guarda de ataque físico para Construct imóvel

## Problema

O PDF diz que Construct sem Strength e Agility não pode exercer força nem agir
fisicamente, mas pode usar Dexterity para controles remotos (Cap. 7, p. 231).
O runtime já possui `SessionAttackRestriction` e o executor de Power Attack já
passa por `assertSessionAttackAllowed`, porém a restrição só cobria Dexterity
ausente e Fighting ausente.

## Decisão

- Estender a consulta de ataque com um `actionNature` opcional (`physical` ou
  `mental`).
- Quando a natureza for `physical` e `FOR` + `AGI` estiverem ausentes, retornar
  `physical-forbidden` e falhar antes da rolagem.
- Passar a natureza fornecida por `PowerAttackUseRequest` para essa guarda.
- Manter ataques mentais permitidos e não bloquear toda ação física: controles
  remotos, ações manuais e ataques genéricos sem natureza exigem contratos
  próprios.

## Invariantes

1. A regra exige o par completo `FOR/AGI`; ausência isolada não bloqueia.
2. Restrição de Dexterity ausente mantém precedência e mensagem existentes.
3. A guarda roda antes de qualquer d20, mutação de sessão ou gasto de ação.
4. Requests legados sem `actionNature` continuam compatíveis.

## Fora de escopo

- ataques genéricos sem classificação de natureza;
- poderes não-ataque, controles remotos, movimento, força fora de ataque;
- compra de habilidades ausentes, UI, journal, persistência, Firebase;
- ficha completa de exemplo.

## Validação

- RED: adicionar restrição para par ausente, ataque físico de poder sem rolagem
  e ataque mental permitido.
- GREEN: reutilizar o contrato existente de restrição e encaminhar a natureza
  no caller de Power Attack.
- Regressão: sessão, combate, power-uses e suíte completa.
