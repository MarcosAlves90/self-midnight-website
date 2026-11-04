# Design Spec: Stabilize Cure

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** `power-uses` Cure extras

## Context

The Cure catalog has the rule gap for `estabilizar`: a Cure user with this extra is automatically successful when stabilizing a Moribundo target. The current generic Cure executor always rolls, so implementing this as a synthetic d20 result would misrepresent the rule and pollute roll history.

## Source rule

Mutantes & Malfeitores 3ª edição, Cap. 5, p. 103: Estabilizar makes tests to stabilize a Moribund character automatically successful.

## Decision

Add the missing `estabilizar` modifier to `EFFECT_SPECIFIC_EXTRAS` with `appliesTo: ["cura"]` and expose a dedicated `executePowerCureStabilize` operation. The operation validates the Cure effect, selected modifier, participants, and Moribundo condition, consumes the declared Cure action, and removes exactly that condition without invoking a roller.

The generic `executePowerCure` remains the operation for ordinary Cure, Energizante, and Ressurreição checks. An orchestration layer can select the dedicated automatic path when the target is Moribundo.

## Contract and invariants

- The operation requires `estabilizar` selected on the requested `cura` effect.
- Missing participants, wrong effect, missing extra, unavailable action, or missing Moribundo fail before session mutation.
- No d20 roller exists in this contract and no roll history entry is fabricated.
- Exactly one Moribundo condition is removed; other damage/fatigue conditions remain.
- The declared encounter action is consumed once; no extra action or check is created.
- Inputs remain immutable and the change flows through `applySessionEvent`.

## Non-goals

Automatic handling inside the generic Cure result, Area/À Distância targeting, Empático backlash, Ressurreição retry, history, persistence, authorization, and UI routing remain outside this slice.
