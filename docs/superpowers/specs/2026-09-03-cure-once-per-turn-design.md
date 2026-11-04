# Design Spec: Cure Once Per Turn

**Date:** 2026-09-03  
**Status:** Approved for implementation  
**Scope:** Cure action economy in `encounter-state` and `power-uses`

## Context

The Cure power can reduce its action cost, but the rule still limits the user to one Cure use per turn. The current action budget is split by action type, so a caller could otherwise use Cure once as a standard action and again as a move or free action in the same turn.

## Source rule

Mutantes & Malfeitores 3ª edição, Cap. 5, p. 103: the action extra reduces the action required to use Cure, but Cure cannot be used more than once per turn.

## Decision

Add an optional encounter ledger keyed by participant and explicit turn key (`round:activeParticipantId`). A Cure operation checks that ledger before consuming its action, then records the use after the action is consumed. The ledger naturally permits the same participant again after their next turn begins, without scanning or mutating historical turns.

Both `executePowerCure` and `executePowerCureStabilize` use the same encounter event, so ordinary Cure, Energizante, Ressurreição, and automatic Estabilizar share one invariant.

## Invariants

- A participant can record at most one Cure use for the current turn key.
- A rejected second use consumes no action and emits no session event.
- A failed Cure roll still counts as the use for that turn, matching the action economy.
- Validation failures before the operation starts do not create a ledger entry.
- Advancing to a different turn key permits a new Cure use; no cleanup scan is required.
- Existing encounter states without the optional ledger remain compatible.

## Non-goals

This slice does not implement action-reduction validation, Area, À Distância, Empático, Persistente, retry timing, history, persistence, authorization, or UI.
