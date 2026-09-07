---
title: Homing Multi-target Union Journal Bridge Design
type: design-spec
status: approved-for-implementation
created: 2026-09-07
---

# Homing Multi-target Union Journal Bridge

## Goal

Permitir que o journal receba eventos versionados da união de Homing
multi-alvo, reproduzindo-os nos três estados especializados já existentes sem
criar uma segunda fonte de verdade no `EncounterState`.

## Scope

- Adicionar eventos `replace-homing-multi-target-schedule`,
  `enqueue-homing-multi-target-schedules` e
  `consume-homing-multi-target-schedules`.
- Validar a união uma vez e despachar cada kind para o reducer especializado
  equivalente.
- Preservar os eventos legados, seus formatos e suas validações de
  participantes.
- Não adicionar um campo union paralelo ao estado nesta fatia.

## Invariants

- Replace divide a snapshot versionada e substitui os três estados legados,
  inclusive listas vazias.
- Enqueue agrupa por `kind`, substituindo identidades dentro de cada família.
- Consume despacha o mesmo `dueTurnKey` para cada família e mantém a semântica
  de consumo exato.
- O journal registra o evento union; replay produz o mesmo estado que a
  aplicação direta do evento.
- Inputs e estado original permanecem imutáveis.

## Source discipline

As regras preservadas continuam sendo as do PDF inglês: Weaken no Cap. 6,
p. 186; Homing no Cap. 6, p. 193; Multiattack no Cap. 6, p. 195. O bridge é
somente serialização/replay do motor.

## Out of scope

Não migrar ainda o armazenamento canônico, `advanceEncounterTurn`, orçamento
compartilhado, seleção de alvo, lock, autorização ou UI. Essas mudanças exigem
uma fatia posterior com compatibilidade explícita.
