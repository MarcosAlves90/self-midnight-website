import type { SavingThrowResolution } from "../../combat-resolution";
import type { SessionEvent, SessionState } from "../../session-state";
import { applySavingThrowConsequence } from "./apply-saving-throw-consequence";
import type { SavingThrowConsequence } from "./types";

export interface SavingThrowConsequencesResult {
  resolution: SavingThrowResolution;
  consequences: readonly SavingThrowConsequence[];
  state: SessionState;
  events: readonly SessionEvent[];
  changed: boolean;
}

export function applySavingThrowConsequences(
  state: SessionState,
  resolution: SavingThrowResolution,
  consequences: readonly SavingThrowConsequence[],
): SavingThrowConsequencesResult {
  if (!Array.isArray(consequences) || consequences.length === 0) {
    throw new Error("saving throw consequences must not be empty");
  }

  let nextState = state;
  const events: SessionEvent[] = [];
  for (const consequence of consequences) {
    const applied = applySavingThrowConsequence(
      nextState,
      resolution,
      consequence,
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
