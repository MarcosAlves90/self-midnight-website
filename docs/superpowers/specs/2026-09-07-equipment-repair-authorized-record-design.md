# SDD — Record autorizado para decisões de reparo de Equipment

## Objetivo

Compor uma decisão de reparo já produzida com a allowlist de adjudicação e o
metadata do journal, emitindo um record versionado somente quando há evento.

## Fonte normativa

O PDF inglês exige Technology para o reparo e mantém jury-rig como restauração
temporária de um problema (Cap. 7, pp. 128 e 213). A separação entre
adjudicação, persistência e regra do jogo é uma decisão arquitetural do código,
não uma regra inventada do livro.

## Gap antes da fatia

O site tinha authorization/journal genéricos para `EquipmentLifecycleEvent`, e
a aplicação local já produzia `event` ou `no-event`, mas não havia uma ponte
que evitasse criar record para falha ou que reaproveitasse a allowlist sem
duplicar validação de metadata.

## Decisão de fronteira

`createAuthorizedEquipmentRepairLifecycleRecord` recebe a decisão, o
`adjudicatorId`, a autorização e o metadata. `no-event` vira `no-record`; um
evento passa pela factory de autorização existente e então pelo constructor do
journal. Não há Firebase, lookup de claims, catalog membership ou append remoto.

## Contrato

- Sucesso normal/jury-rig produz record sem `adjudicatorId` dentro do evento.
- Falha resolvida/automática não valida autorização nem cria record.
- Adjudicador fora da allowlist falha pela mensagem/boundary existente.
- Metadata, versão, replay, duplicate e conflict continuam sob responsabilidade
  do journal existente.

## Não objetivos

- Não inventar role de GM, verificar token, escolher campanha/sessão ou gravar
  no Firebase.
- Não aplicar o evento ao ledger; isso já é uma etapa local separada.
- Não alterar versão do envelope ou duplicar `validateEquipmentLifecycleEvent`.

## Validação

RED deve cobrir record normal/jury-rig, `no-record`, allowlist, metadata e
replay. GREEN deve usar somente as factories públicas existentes e manter a
identidade do adjudicador fora do evento serializado.
