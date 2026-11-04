import type { AttackResolution } from "../../combat-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import { applyCombatConsequence } from "./apply-combat-consequence";
import { validateAttackResolution } from "./apply-attack-consequence";
import type { AttackConsequence } from "./types";

export interface AttackConsequencesResult {
  resolution: AttackResolution;
  consequences: readonly AttackConsequence[];
  state: SessionState;
  events: readonly SessionEvent[];
  changed: boolean;
}

export function applyAttackConsequences(
  state: SessionState,
  resolution: AttackResolution,
  consequences: readonly AttackConsequence[],
): AttackConsequencesResult {
  validateAttackResolution(resolution);
  if (!Array.isArray(consequences) || consequences.length === 0) {
    throw new Error("attack consequences must not be empty");
  }

  let nextState = state;
  const events: SessionEvent[] = [];
  for (const consequence of consequences) {
    const applied = applyCombatConsequence(
      nextState,
      resolution.request.targetId,
      resolution.outcome === "hit",
      consequence,
      "condition participant must match attack target",
    );
    nextState = applied.state;
    if (applied.event !== null) {
      events.push(applied.event);
    }
  }

  return {
    resolution,
    consequences,
    state: nextState,
    events,
    changed: nextState !== state,
  };
}
