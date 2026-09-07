# SDD — Equipment on-hand por cena

## Objetivo

Representar no motor de sessão o uso temporário de um item de `equipment`
que não estava sendo carregado pelo personagem. A operação só pode ser
concluída quando o chamador informar a decisão explícita do mestre; quando
aprovada, consome exatamente um Ponto Heroico e fica válida até
`endSessionScene`.

## Fonte normativa

O PDF inglês, Cap. 7, p. 213, diz que o mestre pode permitir o gasto de um
Ponto Heroico para deixar um equipamento específico `on-hand` naquele momento.
Isso é um uso único por uma cena e o mestre decide se o item pode estar
disponível. O mesmo capítulo afirma que Devices não seguem essa limitação de
transporte e uso temporário.

## Contrato

- `ParticipantSessionState.onHandAssetIds` é opcional para preservar estados
  legados e lista os IDs de equipamentos concedidos na cena atual.
- `SessionEvent` ganha `grant-equipment-on-hand`; o evento exige participante e
  ID não vazios, não duplica concessões e não tenta decidir se o ID é um
  equipamento. A validação do catálogo pertence ao executor de ativos.
- `HeroPointPurpose` ganha `equipment-on-hand`, mantendo o ledger de gasto
  existente.
- `executeEquipmentOnHand(session, assets, request, decision)` valida catálogo
  e participante antes de qualquer mutação. `decision: "denied"` retorna a
  sessão intacta e nenhum evento; `"approved"` aplica em ordem o gasto e a
  concessão.
- Só `kind: "equipment"` pode ser solicitado. `kind: "device"` é sempre
  `available` no projetor de disponibilidade e nunca pede Ponto Heroico.
- Equipamento aprovado fica disponível no projetor apenas enquanto seu ID
  estiver em `onHandAssetIds`; `endSessionScene` limpa a lista.

## Não objetivos

- Não criar autoridade de mestre, autenticação, adapter Firebase, endpoint,
  persistência remota ou UI.
- Não modelar perda, dano, reparo, reposição, munição, transferência ou
  efeitos operacionais de armas/armaduras.
- Não transformar o cadastro de ativos em catálogo automático de regras.

## Invariantes e falhas

- O executor nunca debita o ponto antes de saber que o ativo existe, é
  `equipment`, o participante existe e ainda não tem o item `on-hand`.
- Saldo vazio falha pelo mesmo contrato do ledger de sessão e não altera a
  sessão original.
- Estados legados sem `onHandAssetIds` continuam válidos e são tratados como
  lista vazia.

## Validação

RED deve cobrir aprovação, recusa, Device, saldo vazio, duplicidade,
desconhecidos, disponibilidade e expiração de cena. GREEN deve incluir replay
do evento pelo journal existente e a regressão da suíte.
