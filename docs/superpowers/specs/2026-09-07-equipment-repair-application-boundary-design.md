# SDD — Boundary de aplicação do check de reparo de Equipment

## Objetivo

Compor o perfil explícito de um Equipment com os dados de um participante e
produzir um `CharacterSkillCheckRequest` de `TECNOLOGIA`, mantendo o ledger e a
resolução de dados fora desse boundary.

## Fonte normativa

O PDF inglês define Technology como a perícia para operar, construir e reparar
dispositivos/equipamentos e mantém os modificadores de reparo no contrato de
Technology (Cap. 4, pp. 127–128). Equipment danificado exige Technology para
ser reparado (Cap. 7, p. 213). A fatia anterior já compõe CD, modifiers e
duração; esta apenas conecta isso à ficha do participante.

## Gap antes da fatia

O plano de check podia alimentar `resolveSkillCheck`, mas não havia um boundary
que verificasse se o asset de origem era Equipment nem que montasse a requisição
de personagem com skills, atributos e sessão. Isso deixava a identidade do
participante e a validação Device dispersas nos callers.

## Decisão de fronteira

`prepareEquipmentRepairCheck` recebe um catálogo de assets, `assetId`, perfil de
construção, `participantId`, skills/atributos e contexto opcional de sessão. Ele
valida e compõe um plano, retorna um envelope com asset/participante e cria um
`CharacterSkillCheckRequest`. Não executa d20, não consulta lifecycle, não
declara sucesso e não persiste.

## Contrato

- Asset ausente falha; `device` falha com a mesma fronteira de Equipment.
- `participantId` não vazio é obrigatório para o envelope.
- Sem `SessionState`, a requisição omite `session` e `participantId`, pois a
  projeção de condições só pode receber os dois juntos.
- Com `SessionState`, ambos são encaminhados para que o resolver aplique as
  projeções existentes.
- O perfil (`buildDifficulty`, `buildTimeRank`) permanece caller-owned e é
  passado ao `createEquipmentRepairCheckPlan`.

## Não objetivos

- Não verificar o estado danificado, emitir evento de reparo ou autorizar GM.
- Não inferir CD/tempo pelo `pointCost` ou alterar `CharacterAsset`.
- Não incluir Firebase, UI, persistência, roll, resultado ou mutation de sessão.

## Validação

RED deve cobrir requisição normal, contexto de sessão, integração com o
resolver, Device, asset ausente, participante inválido e imutabilidade. GREEN
deve preservar o contrato de `CharacterSkillCheckRequest` sem duplicar as
regras de modifiers.
