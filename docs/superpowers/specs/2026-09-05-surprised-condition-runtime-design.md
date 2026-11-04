# Design: Surprised Condition Runtime

## Objetivo

Projetar a condição `Surprised` já persistida no estado de sessão para as duas
consequências que o runtime atual consegue representar sem novos contratos:
restrição de ação `Stunned` e redução de defesa ativa `Vulnerable`.

## Autoridade da regra

O PDF primário em inglês de _Mutants & Masterminds Deluxe Hero's Handbook_,
Cap. 1, pp. 17–19, descreve `Surprised` como uma condição que deixa a
personagem `Stunned` e `Vulnerable`, pega desprevenida e incapaz de agir.
`Stunned` supersede `Dazed`; `Vulnerable` reduz as defesas ativas à metade,
arredondando para cima.

## Evidência no código

- O ledger de sessão aceita IDs arbitrários, mas o catálogo derivado não
  reconhecia `surpreso` nem `surprised`.
- `getSessionActionRestriction` já projeta `Stunned` para `atordoado` e
  `stunned`, mas não para a condição composta Surprised.
- `getActiveDefenseCondition` já centraliza a projeção de `vulneravel` para
  `projectCharacterDefenses` e `projectCharacterToughness`.

## Decisões

1. Adicionar `SURPRISED_CONDITION_IDS = ["surpreso", "surprised"]` e o
   predicado `isSurprisedCondition` em `condition-implications.ts`.
2. Fazer a guarda de ações reutilizar o predicado no ramo `stunned`, mantendo
   a precedência existente sobre `dazed`.
3. Fazer a projeção de defesa ativa tratar Surprised como `vulneravel`,
   reutilizando o caminho existente de arredondamento e propagação.
4. Não gravar `stunned` ou `vulneravel` derivados no ledger.
5. Não criar surpresa automaticamente a partir de iniciativa, Perception,
   ataques, cobertura, posição, distância, UI ou replay.

## Invariantes

- Os aliases português e inglês têm comportamento idêntico.
- A consulta continua pura e limitada ao participante consultado.
- `Stunned` continua vencendo `Dazed`; `Defenseless` continua vencendo
  `Vulnerable`.
- Condições independentes permanecem no ledger sem duplicação.
- Dados existentes sem Surprised permanecem com o comportamento atual.

## Critérios de aceite

- `surpreso` e `surprised` são reconhecidos pelo catálogo público.
- Ambos retornam `stunned` em `getSessionActionRestriction`.
- Ambos reduzem somente `aparar` e `esquiva` via `projectCharacterDefenses`,
  com arredondamento para cima.
- `indefeso` continua vencendo Surprised em qualquer ordem.
- Testes cobrem precedência, aliases, participante ausente e imutabilidade
  onde a API já possui esse contrato.
- Não há mudança em iniciativa, rolagens, percepção, criação automática de
  condições, persistência ou UI.

## Riscos e limites

O modelo não contém ainda uma fonte de eventos para determinar quando uma
personagem fica surpresa ou deixa de ficar surpresa. A fatia representa
somente uma condição explicitamente persistida. O significado de `Vulnerable`
para outras mecânicas futuras deve continuar passando pela projeção central,
sem repetir a lista de aliases em executores.

## Referências

- [[_Pesquisa - Surprised Condition Runtime]]
- [[04 Gaps - Combate, Condições e Recursos De Sessão]]
- [[02 Mapa De Cobertura Atual]]
- [[10 Backlog Priorizado - Plataforma M&M]]
