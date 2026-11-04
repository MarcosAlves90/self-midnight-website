# Design — façanha de poder com salvamento

## Objetivo

Levar o benefício `power-stunt` a um salvamento real usando uma alternativa declarada no poder, sem copiar a lógica de uso de poder.

## Contrato

- `executeExtraEffortPowerStuntSavingThrow(encounter, session, request, rollD20?)` recebe o poder raiz, a alternativa, o efeito alternativo e o uso de salvamento.
- O participante do esforço deve coincidir com `use.actorId`.
- A alternativa resolvida por `executeExtraEffortPowerStunt` substitui o poder apenas no request efetivo do salvamento.
- A ação e a CD seguem `executePowerSavingThrow` e a graduação da alternativa.
- O retorno expõe a façanha, o uso, a sessão e o encontro derivados.

## Invariantes

- A alternativa precisa estar declarada no poder raiz e o efeito precisa existir nela.
- Efeitos permanentes continuam bloqueados pelo benefício `power-stunt`.
- Repetição, ação indisponível e erro de roller não expõem estado parcial.
- Poderes, alternativas, requests e estados de entrada permanecem imutáveis.

## Fora de escopo

- Ataques alternativos, consequências automáticas, expiração persistida ou UI.
