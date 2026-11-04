# Design Spec: Resurrection Cure

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** `power-uses` Cure execution

## Context

The basic Cure executor deliberately leaves `morto` untouched. The catalog already contains the `ressurreicao` extra, but there is no typed way to provide the time since death or resolve the CD 20 restoration window.

## Source rule

Mutantes & Malfeitores 3ª edição, Cap. 5, p. 103: Ressurreição restores a dead target when the time since death is less than the Cure rank; the user makes a Cure check against CD 20, and success changes the target to Incapacitado as if just stabilized. A failed attempt can be retried only with extra effort.

## Decision

Extend `PowerCureUseRequest` with `minutesSinceDeath?: number` and `PowerCureUseResult` with:

```ts
resurrection: {
  status: "restored" | "failed";
  minutesSinceDeath: number;
  retryRequiresExtraEffort: boolean;
} | null;
```

When the target has `morto` and the requested power contains the `ressurreicao` modifier for `cura`, the executor requires an explicit non-negative finite `minutesSinceDeath`, verifies it is below the effective rank, rolls the existing Cure check against CD 20, and consumes the declared action once. On success it replaces the selected `morto` condition with `incapacitado`; on failure it leaves the session unchanged and returns `retryRequiresExtraEffort: true`.

Without the extra, a dead target remains unsupported. `retryRequiresExtraEffort` is an explicit handoff to the future extra-effort/history boundary; this slice does not pretend to prove a prior failed attempt or consume extra effort.

## Contract and invariants

- The existing damage and Energizante paths remain unchanged and return `resurrection: null`.
- The time window is strict: `minutesSinceDeath < effect.rank`.
- Eligibility and malformed time fail before a roll or action consumption.
- A failed resurrection consumes the Cure action but emits no session events.
- A successful resurrection emits only remove-Morto and apply-Incapacitado events, preserves condition identity/origin/components, and clears death-only fields.
- Inputs remain immutable; all state changes flow through `applySessionEvent`.

## Non-goals

Retry enforcement/extra-effort consumption, death timestamps in persisted sessions, Progression, Empático, disease/poison recovery, Area, À Distância, Stabilize, UI, history, and replay remain outside this slice.
