# Plano: falha automática de Absent Ability no Treatment de Moribundo

## Objetivo

Impedir que Treatment estabilize Moribundo por um check de Intellect ausente,
transportando o outcome automático através do executor sem d20.

## Fatias de implementação

1. Escrever RED para ator sem `INT`, sucesso e falha normais.
2. Trocar o caller para `resolveCharacterSkillCheckOutcome`, encaminhando
   sessão e participante.
3. Adaptar `MoribundTreatmentResult` ao outcome discriminado sem duplicar
   regra de Absent Ability.
4. Rodar foco, regressão relacionada, typecheck, lint, build, Prettier e diff
   check.
5. Atualizar Obsidian e preparar commit/push conforme o protocolo operacional.

## Critério de aceite

Treatment de um ator com `INT` ausente retorna `automatic-failure`, não chama o
roller, não emite evento e mantém a condição Moribundo; atores elegíveis
preservam o comportamento anterior.
