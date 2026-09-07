# SDD — Ciclo de vida de Equipment

## Objetivo

Representar o fato de um Equipment ter sido danificado, perdido ou destruído
e permitir registrar sua reposição sem contaminar o build persistente nem o
estado transitório de uma cena.

## Fonte normativa

O PDF inglês trata falha de Equipment como uma complicação dramática, não como
contabilidade automática de munição, combustível ou durabilidade (Cap. 7,
p. 213). Repor Equipment danificado, destruído ou perdido exige tempo e
recursos, com a quantidade de tempo sob decisão final do mestre; o mestre
também pode permitir um Ponto Heroico para obter a reposição como on-hand
(Cap. 7, pp. 213–214). Devices não seguem essa limitação de transporte.

## Decisão de fronteira

Não há aggregate de campanha ou adapter persistente no workspace. O domínio
entregará somente um ledger puro, `EquipmentLifecycleState`, recebido e
devolvido pelo caller. O caller decide se o estado vive em campanha, sessão
ou outro contexto e é responsável por autoridade, armazenamento e journal.

## Contrato

- A ausência de uma entrada significa `intact`; entradas explícitas podem ser
  `damaged`, `lost` ou `destroyed`.
- `set-equipment-condition` exige `source: gm-complication | gm-adjudication`
  e substitui a condição anterior sem criar contadores de uso.
- `restore-equipment` só funciona para uma condição não intacta e exige
  `source: time-and-resources | hero-point-on-hand`.
- O contrato apenas registra a adjudicação. Não mede tempo, não debita
  recursos, não gasta Ponto Heroico e não concede automaticamente on-hand.
  Uma futura composição poderá encadear `executeEquipmentOnHand` quando
  existir authority boundary.
- Somente `CharacterAsset.kind === equipment` pode entrar no ledger. Devices
  continuam fora por regra do livro.

## Não objetivos

- Não adicionar `status` ao `CharacterAsset` nem persistir condição no build.
- Não modificar `SessionState`, `endSessionScene`, UI, Firebase ou repositórios.
- Não modelar munição, combustível, reparo por perícia, perfis de combate,
  compartilhamento ou consequências de Equipment.

## Invariantes

- Cada par `participantId + assetId` tem no máximo uma entrada.
- `intact` não é armazenado como entrada.
- Aplicar o mesmo estado é no-op; restaurar algo já intacto é erro.
- Eventos sem catálogo de Equipment válido falham antes de alterar o estado.

## Validação

RED deve cobrir condição inicial, transições, restauração pelos dois modos,
Device, duplicidade, imutabilidade, no-op, entradas inválidas e ausência de
contabilidade automática. GREEN deve validar o ledger isolado sem fingir
persistência remota.
