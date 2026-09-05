import { describe, expect, it } from "vitest";

import {
  ATTACKED_REACTION_TRIGGER_KIND,
  applyEncounterEvent,
  createEncounterState,
} from ".";
import type {
  ActionBudget,
  EncounterActionType,
  EncounterActionNature,
  EncounterEvent,
  EncounterParticipant,
  EncounterState,
} from ".";

describe("encounter-state public API", () => {
  it("exposes encounter functions and types from the module root", () => {
    const participant: EncounterParticipant = {
      id: "hero",
      label: "Hero",
      initiative: 10,
    };
    const event: EncounterEvent = {
      type: "add-participant",
      participant,
    };
    const initialState: EncounterState = createEncounterState("scene-1");
    const actionType: EncounterActionType = "standard";
    const actionNature: EncounterActionNature = "mental";
    const budget: ActionBudget = { standard: 1, move: 1, free: 1 };

    const result = applyEncounterEvent(initialState, event);

    expect(actionType).toBe("standard");
    expect(actionNature).toBe("mental");
    expect(budget.standard).toBe(1);
    expect(result.state.participants.hero).toEqual(participant);
    expect(result.state.initiativeOrder).toEqual(["hero"]);
    expect(ATTACKED_REACTION_TRIGGER_KIND).toBe("attacked");
  });
});
