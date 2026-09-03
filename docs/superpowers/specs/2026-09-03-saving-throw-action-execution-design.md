# Execução de salvamento no encontro — Design

## Objetivo

Compor um salvamento originado por uma ação com o orçamento do participante ativo, reutilizando o mesmo consumo de ação dos ataques.

## Escopo

- resolver `SavingThrowRequest` uma vez;
- consumir `EncounterActionType` explícito do `attackerId`;
- exigir participante ativo, encontro iniciado e saldo disponível por `applyEncounterEvent`;
- preservar `SavingThrowResolution` e retornar o novo encontro sem mutação.

## Fora de escopo

- aplicar dano, Aflição, condições ou qualquer `SessionState`;
- inferir salvamento, CD, ação ou rank a partir de `Power`;
- reações, ações extras, UI, Firebase, persistência e sincronização.

## Invariantes

- ataque e salvamento compartilham a mesma operação de consumo de ação;
- requests inválidos não consomem; uma rolagem válida e uma ação válida produzem uma transição;
- miss/falha de salvamento ainda consome a ação declarada;
- resolução e encontro permanecem separados.

## Evidência de regra

`Mutantes e Malfeitores 3e`, Cap. 8, pp. 177–194, organiza ações, ataques e salvamentos no fluxo do turno. A categoria de ação permanece explícita para evitar generalizações sobre cada efeito.
