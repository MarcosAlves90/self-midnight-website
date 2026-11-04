# SDD — Aplicação da decisão de reparo no ledger de Equipment

## Objetivo

Aplicar ao ledger puro somente uma decisão de reparo que já passou pelo
resolver, preservando `no-event` sem mutação e reutilizando as guardas existentes
para Equipment `damaged`, `lost` e `destroyed`.

## Fonte normativa

O PDF inglês exige Technology para reparar Equipment (Cap. 7, p. 213) e define
jury-rig como restauração temporária de um único problema (Cap. 7, p. 128). A
regra não autoriza reparar item perdido/destruído como se fosse apenas dano;
reposição é uma decisão separada sob tempo/recursos e adjudicação.

## Gap antes da fatia

O factory já convertia sucesso em evento, e `applyEquipmentLifecycleEvent` já
conhecia as transições, mas não havia uma fronteira nomeada que carregasse a
decisão completa até o ledger. Callers poderiam aplicar evento em falha ou
duplicar o tratamento de `no-event`.

## Decisão de fronteira

`applyEquipmentRepairLifecycleDecision` recebe estado, catálogo de assets e a
decisão. Para `no-event`, retorna o mesmo estado e `changed: false`. Para
`event`, delega integralmente ao reducer de lifecycle e retorna o evento
aplicado, sem persistir, autorizar ou abrir sessão.

## Contrato

- Sucesso normal remove dano `damaged` conforme `repair-equipment`.
- Sucesso jury-rig registra a projeção temporária conforme
  `jury-rig-equipment`; o dano bruto continua no estado.
- Falha resolvida/automática não chama o reducer e preserva a mesma referência
  de estado.
- Guardas de asset, Device, `lost`, `destroyed` e estado inválido continuam no
  lifecycle; o wrapper não as duplica.

## Não objetivos

- Não resolver Technology, escolher Feature, autorizar GM ou persistir journal.
- Não importar Firebase/SessionState nem iniciar expiração automática.
- Não alterar regras do reducer existente ou criar uma segunda fonte de
  transições.

## Validação

RED deve cobrir aplicação normal/jury-rig, preservação de dano bruto,
no-evento imutável e delegação das guardas. GREEN deve ser um boundary fino,
determinístico e sem efeitos externos.
