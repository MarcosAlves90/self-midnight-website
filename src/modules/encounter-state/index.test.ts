import { describe, expect, it } from "vitest";

import {
  applyEncounterEvent,
  createEncounterState,
} from ".";
import type {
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

    const result = applyEncounterEvent(initialState, event);

    expect(result.state.participants.hero).toEqual(participant);
    expect(result.state.initiativeOrder).toEqual(["hero"]);
  });
});
