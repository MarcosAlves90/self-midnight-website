# SDD — Aplicação do resultado de Technology no lifecycle de Equipment

## Objetivo

Converter um resultado já resolvido de Technology em um evento de lifecycle
normal ou jury-rigged, preservando falhas como decisão explícita sem aplicar
estado, persistência ou autorização dentro do boundary.

## Fonte normativa

O PDF inglês exige Technology para reparar Equipment e define os modificadores
de reparo (Cap. 4, pp. 127–128; Cap. 7, p. 213). Jury-rig corrige somente um
problema, restaura temporariamente até o fim da cena e não pode ser repetido
antes do reparo completo (Cap. 7, pp. 128 e 213).

## Gap antes da fatia

O sistema já preparava e resolvia o check de personagem, e o lifecycle já
aceitava `repair-equipment`/`jury-rig-equipment`, mas faltava a ponte que
garantisse que o resultado pertence à preparação e que falha não vira evento
de sucesso. Também faltava transportar explicitamente qual modo de dano o
jury-rig corrigiria.

## Decisão de fronteira

`createEquipmentRepairLifecycleDecision` recebe a preparação e um
`CharacterSkillCheckOutcome`. Em sucesso, cria somente o evento serializável;
em falha resolvida ou automática, retorna `no-event` com a razão. O caller
continua responsável por aplicar o evento ao estado, autorizar, persistir ou
decidir uma complicação.

## Contrato

- Preparação `normal` + sucesso → `repair-equipment`.
- Preparação `jury-rigged` + sucesso + `juryRigDamageMode` explícito →
  `jury-rig-equipment` com `feature-loss` ou `circumstance-penalty`.
- Falha e falha automática nunca produzem evento.
- Resultado cuja requisição não corresponde ao target/modifiers/participante da
  preparação falha antes de criar o evento.
- A evidência enviada ao lifecycle é somente `TECNOLOGIA + success`; graus e
  detalhes do resolver não são inventados no evento.

## Não objetivos

- Não aplicar `applyEquipmentLifecycleEvent`, não verificar estado `damaged` e
  não repetir autorização/journal.
- Não decidir qual Feature foi perdida, não resolver complicação e não persistir.
- Não acoplar Firebase, UI ou SessionState ao evento puro.

## Validação

RED deve cobrir eventos normal/jury-rig, falha, falha automática, modo de dano
ausente e resultado incompatível. GREEN deve produzir eventos aceitos pelo
validador existente e manter o caller no controle da aplicação.
