# Design Spec: Cure Dispatch

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** `power-uses` Cure orchestration

## Context

The `estabilizar` extra already has a dedicated no-roll operation, but callers must choose that operation themselves. This makes the feature easy to bypass and leaves the public use boundary inconsistent with ordinary Cure.

## Decision

Add `executePowerCureUse` as a small orchestration boundary. It receives the same encounter, session, and Cure request used by the existing operations, then selects:

1. `executePowerCureStabilize` when the requested power has `estabilizar` applied to `cura` and the target currently has Moribundo.
2. `executePowerCure` for every other target or modifier combination.

The result has an explicit `kind` discriminator: `automatic-stabilization` or `rolled`. The automatic path must not receive or invoke a roller.

## Invariants

- The dispatcher does not mutate encounter, session, request, power, or modifier lists.
- Target selection is based only on the persisted session condition and selected power modifier; no condition is inferred or created.
- A Moribundo target with `estabilizar` consumes one declared action and removes only Moribundo through the existing dedicated operation.
- All non-Moribundo uses preserve the current `executePowerCure` contract and roller behavior.
- Invalid effect, participant, action, modifier, or request data remains validated by the selected operation.

## Non-goals

Area, À Distância, Empático, Persistente, Ressurreição retry authorization, history, persistence, authorization policy, and UI remain outside this slice.
