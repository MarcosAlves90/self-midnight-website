# Design — poder elevado com salvamento

## Objetivo

Levar o benefício `power` do esforço extra a uma resolução real de salvamento, aplicando a graduação elevada ao cálculo da CD.

## Contrato

- `executeExtraEffortPowerSavingThrow(encounter, session, request, rollD20?)` recebe um `PowerSavingThrowUseRequest` e o contexto do esforço.
- O participante do esforço deve coincidir com `use.actorId`.
- O efeito declarado pelo uso é elevado em uma graduação pelo caminho existente de `executeExtraEffortPower`.
- A CD derivada usa a graduação elevada; uma CD explícita mantém rótulo e recebe o delta da graduação.
- O retorno expõe o benefício, o uso do poder, a sessão e o encontro derivados.

## Invariantes

- Efeitos permanentes continuam bloqueados.
- O benefício é consumido uma vez por `turnKey`; a ação do poder é consumida pelo executor existente.
- Falha de ação, validação ou roller não expõe a sessão consumida localmente.
- Power, requests e estados de entrada permanecem imutáveis.

## Fora de escopo

- Aplicação automática de consequências, dano, Aflição, expiração persistida ou UI.
