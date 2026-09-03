import { describe, expect, it } from "vitest";

import { applyEncounterEvent, createEncounterState } from "../encounter-state";
import { applySessionEvent, createSessionState } from "../session-state";
import { executeExtraEffortAction } from ".";
import type { ExtraEffortActionRequest } from ".";

describe("extra-effort-uses public barrel", () => {
  it("exports the action benefit operation and request contract", () => {
    let encounter = createEncounterState("encounter-1");
    encounter = applyEncounterEvent(encounter, {
      type: "add-participant",
      participant: { id: "hero-1", label: "Herói", initiative: 10 },
    }).state;
    encounter = applyEncounterEvent(encounter, {
      type: "start-encounter",
    }).state;
    const request: ExtraEffortActionRequest = {
      participantId: "hero-1",
      turnKey: "round-1:hero-1",
      actionType: "move",
    };
    const session = applySessionEvent(createSessionState(), {
      type: "record-damage",
      participantId: "hero-1",
      amount: 1,
    }).state;

    const result = executeExtraEffortAction(
      encounter,
      session,
      request,
    );

    expect(result.encounter.actionsByParticipant["hero-1"].move).toBe(2);
  });
});
