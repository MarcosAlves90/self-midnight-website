# Design Spec: Energizing Cure

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** `power-uses` Cure execution

## Context

The basic `Cura` operation already recovers damage conditions and Resistance penalties. The `energizante` extra is present in the power catalog but is not interpreted by the executor, so fatigue conditions are currently rejected as if the target had nothing recoverable.

## Source rule

Mutantes & Malfeitores 3ª edição, Cap. 5, p. 103: Energizante expands Cure to `fatigado` and `exausto`, uses CD 10, requires one degree for Fatigado and two for Exhausted, and transfers the removed fatigue condition to the user. Cure cannot remove the user's own fatigue through this extra, although Hero Points remain a separate recovery path.

## Decision

Interpret the selected `energizante` modifier on a Cure power inside `executePowerCure`:

- Damage conditions keep their current severity order and one-degree-per-condition cost.
- After damage recovery, fatigue candidates are considered in severity order (`exausto`, then `fatigado`). A candidate is removed only when the remaining degrees meet its cost (2 and 1 respectively); unaffordable candidates are skipped so an available lower-cost condition can still be recovered.
- When another participant's fatigue condition is removed, the actor receives a new condition with the same fatigue id and copied payload. The generated instance has a deterministic unique id and source `cure:energizante`.
- When actor and target are the same participant, fatigue candidates are not removed and no backlash is created. Damage recovery remains allowed.

No new power-use action is introduced: the existing Cure action is consumed once, and the existing resolution remains the only roll.

## Contract and invariants

- A Cure power without `energizante` cannot recover `fatigado` or `exausto`.
- Energizante is identified by modifier id and applies to the requested `cura` effect.
- A failed roll consumes the declared action but emits no recovery or backlash events.
- `healed` counts target conditions/penalties recovered, not backlash events.
- Inputs remain immutable; all state changes flow through `applySessionEvent`.
- Existing damage-only behavior and four-argument callers remain valid.

## Non-goals

Ressurreição, Área, À Distância, Estabilizar, Persistente, Empático, Incurável, disease/poison recovery, recovery timers, multi-target selection, and UI remain outside this slice.
