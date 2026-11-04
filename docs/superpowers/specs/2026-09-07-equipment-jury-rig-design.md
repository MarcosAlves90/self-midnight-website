# SDD — Reparo improvisado de Equipment e expiração de cena

## Objetivo

Representar o jury-rigged repair como uma restauração temporária de um único
problema, sem apagar a degradação subjacente nem permitir uma segunda tentativa
antes do reparo completo.

## Fonte normativa

O PDF inglês define em Technology que jury-rigging reduz a CD de reparo em mais
5 (total de `-10` contra a construção), permite o teste como ação padrão,
corrige um único problema e dura apenas até o fim da cena; depois o item deve
ser totalmente reparado e não pode ser jury-rigged novamente antes disso
(Cap. 7, p. 128). A seção de Equipment informa que o jury-rigged repair
temporariamente restaura o item ao normal (Cap. 7, p. 213).

## Decisão de fronteira

O ledger preserva o dano real e registra uma projeção temporária ativa. O caller
de cena envia `expire-jury-rigged-equipment` no fim da cena; o domínio não
importa `SessionState`, não adivinha quando a cena termina e não cria um relógio
global. A projeção operacional volta a `damaged`, enquanto a trava impede novo
jury-rig até `repair-equipment` normal.

## Contrato

- `jury-rig-equipment` exige Technology `success` e um `mode` de dano; aplica
  exatamente uma unidade de reparo temporário, e o evento carrega `check` mas
  não resolve a perícia.
- `EquipmentLifecycleEntry.juryRigged` guarda o modo, `active|expired` e
  `expires: scene`; o dano e suas contagens permanecem preservados.
- `getEquipmentEffectiveCondition` e `getEquipmentEffectiveDamage` subtraem
  somente a unidade jury-rigged enquanto o reparo está ativo; os getters brutos
  preservam o dano persistente.
- `expire-jury-rigged-equipment` é idempotente para um item já expirado e
  converte a projeção para `expired`.
- Repetir jury-rig antes de reparo completo falha; reparo normal remove a
  entrada e libera nova possibilidade futura.
- Journal e autorização aceitam os eventos sem mudar a versão do envelope.

## Não objetivos

- Não calcular CD, grau, tempo rank ou ação dentro do resolver; os modificadores
  normativos são preservados como contrato de planejamento, não como rolagem.
- Não ligar automaticamente ao `endSessionScene`, persistência, Firebase, UI ou
  aggregate de campanha.
- Não permitir múltiplos problemas, não reparar `lost/destroyed` e não tratar
  jury-rig como reparo permanente.

## Validação

RED deve cobrir projeção ativa, preservação do dano, expiração, idempotência,
repetição bloqueada, reparo completo, replay, Device e entradas inválidas.
GREEN deve manter o caller responsável por delimitar a cena.
