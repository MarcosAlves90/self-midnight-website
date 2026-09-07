---
title: Homing Multi-target Versioned Union Design
type: design-spec
status: approved-for-implementation
created: 2026-09-07
---

# Homing Multi-target Versioned Union

## Goal

Criar um envelope versionado mínimo para transportar agendas persistentes de
Homing multi-alvo sem apagar as diferenças entre Dano, Aflição e Enfraquecer.
O envelope será uma fronteira de serialização e composição; a resolução de
cada efeito continuará nos executores especializados.

## Evidence and authority

- O PDF primário em inglês é a fonte normativa para as regras compostas:
  Weaken no Cap. 6, p. 186; Homing no Cap. 6, p. 193; Multiattack no Cap. 6,
  p. 195.
- O código atual demonstra três estados persistentes paralelos, cada um com
  `pending`, `targetId`, `dueTurnKey` e request própria. Os módulos
  `homing-multi-target-{damage,affliction,weaken}-schedule.ts` validam e
  consomem cada request com regras específicas.
- A união abaixo é decisão arquitetural; não altera a regra do PDF nem cria
  orçamento compartilhado, seleção automática ou lock implícito.

## Contract

```ts
type HomingMultiTargetScheduleEntry =
  | { kind: "damage"; schedule: HomingMultiTargetDamageSchedule }
  | { kind: "affliction"; schedule: HomingMultiTargetAfflictionSchedule }
  | { kind: "weaken"; schedule: HomingMultiTargetWeakenSchedule };

interface HomingMultiTargetScheduleState {
  version: 1;
  pending: readonly HomingMultiTargetScheduleEntry[];
}
```

- `version` é obrigatório e permite rejeitar formatos futuros sem interpretar
  dados silenciosamente.
- `kind` é o discriminante obrigatório. A request interna não é inferida por
  `effectId`, nome de poder ou texto livre.
- A identidade de replacement é `kind + occurrenceId` (ou `id` quando não há
  `occurrenceId`), evitando colisões entre envelopes especializados.
- Os adapters `merge`/`split` preservam todos os campos e a ordem relativa de
  cada lista especializada; não clonam ou normalizam sem necessidade.
- `enqueue` substitui a ocorrência do mesmo kind e identidade; `consume`
  remove somente entradas com `dueTurnKey` exato.

## Compatibility and limits

- Os três estados legados continuam públicos e válidos. A união não os remove
  nem altera eventos já serializados.
- A primeira entrega é um contrato de transporte e adapters de compatibilidade.
  A migração do `EncounterState` e do avanço de turno será uma fatia posterior,
  depois que o round-trip e a rejeição de versões forem comprovados.
- Não há `sharedBudget`, target selection, sentidos, ocultação, Countered,
  autorização ou UI neste contrato.
- Não se deve transformar a união em um executor genérico: preservar
  `effectRank`, estágios, `traitId`, resistência, recovery policy e ledger exige
  dispatch especializado.

## Acceptance criteria

- Versão ausente, diferente de `1`, kind desconhecido e shape inválido falham
  antes de qualquer consumo.
- Cada kind usa o validator especializado correspondente.
- `merge` seguido de `split` preserva os três schedules completos, incluindo
  `effectRank`, estágios, `traitId`, `recoveryPolicy` e `dueTurnKey`.
- Enqueue substitui somente a mesma ocorrência do mesmo kind.
- Consume não remove entradas de outro turno e retorna entradas discriminadas.
- Nenhum input é mutado.
