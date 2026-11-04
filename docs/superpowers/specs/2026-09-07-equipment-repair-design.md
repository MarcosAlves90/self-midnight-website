# SDD — Reparo normal de Equipment por Technology

## Objetivo

Representar a remoção da degradação de um Equipment `damaged` quando o caller
já possui um resultado bem-sucedido de Technology, sem executar a perícia dentro
do ledger e sem confundir reparo com reposição de item perdido/destruído.

## Fonte normativa

O PDF inglês estabelece que as penalidades de dano desaparecem quando o item é
reparado e que reparar exige um teste de Technology (Cap. 7, p. 213). A mesma
seção trata reparo improvisado como restauração temporária, mas o workspace não
tem boundary de duração para esse efeito; jury-rigged fica fora desta fatia.

## Evidência no código

`INITIAL_SKILLS` identifica Technology como `TECNOLOGIA`, usada para operar,
construir e reparar mecanismos/equipamentos. O resolvedor de perícias retorna
`ResolutionResult.outcome` como `success` ou `failure`. O caller de reparo pode
resolver esse check antes de criar o evento; o ledger não duplica d20, CD,
modificadores ou graus.

## Contrato

- `repair-equipment` carrega `check.skillId: TECNOLOGIA`,
  `check.outcome: success` e `source: technology-check`.
- Aplicar o evento remove a entrada `damaged`, eliminando contagens de Feature
  perdida e penalidade circunstancial de forma imutável.
- Sem entrada, o item não precisa de reparo; em `lost`/`destroyed`, a operação
  falha e exige o fluxo de reposição.
- O evento é aditivo à versão atual do journal; records anteriores continuam
  reproduzíveis e Devices continuam sob a guarda de catálogo.

## Não objetivos

- Não rolar ou resolver Technology, escolher CD, grau, modificadores ou actor.
- Não implementar jury-rigged, duração, expiração, custo de reparo ou UI.
- Não reparar `lost`/`destroyed`, alterar `CharacterAsset` ou automatizar checks.

## Validação

RED deve cobrir reparo bem-sucedido, remoção de degradação, imutabilidade,
ausência de reparo, lost/destroyed, Device, skill/outcome/source inválidos e
replay pelo journal. GREEN deve permanecer puro e reutilizar o resolvedor apenas
como contrato de entrada, sem importá-lo.
